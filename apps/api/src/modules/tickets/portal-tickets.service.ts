import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma, TicketStatusCategory } from '../../generated/prisma/client';
import type { AuthUser } from '../../common/auth/auth.types';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import type {
  PortalCreateTicketInput,
  PortalListTicketsInput,
  ReopenInput,
  ReplyInput,
} from './portal-tickets.schemas';
import { transition } from './ticket-lifecycle';
import { TicketNotifier } from './ticket-notifier.service';
import { ticketSearchWhere } from './ticket-search';
import { TicketStatusesService } from './ticket-statuses.service';
import {
  eventSelect,
  ticketSelect,
  toTicketView,
  type TicketEventView,
  type TicketView,
} from './ticket-view';

/** O requisitante só vê respostas públicas, cobranças e avisos do sistema, nunca notas internas (H10). */
const PUBLIC_EVENT_TYPES = ['REPLY', 'REMINDER', 'SYSTEM'] as const;

/** Origem da ação do requisitante: tela (padrão) ou resposta por e-mail (H13, com dedupe). */
export interface RequesterOrigin {
  channel: 'WEB' | 'EMAIL';
  emailMessageId?: string;
}
const WEB: RequesterOrigin = { channel: 'WEB' };

export interface PortalTicketDetail extends TicketView {
  events: TicketEventView[];
  /** H12: até quando dá para reabrir (nulo se não está fechado). */
  reopenUntil: Date | null;
  canReopen: boolean;
}

export interface PortalTicketPage extends Page<TicketView> {
  totals: { active: number; waiting: number; resolved: number };
}

/** H09–H12: chamados do requisitante, sempre só os que ele abriu (404 para os demais). */
@Injectable()
export class PortalTicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statuses: TicketStatusesService,
    private readonly settings: SettingsService,
    private readonly notifier: TicketNotifier,
  ) {}

  async list(user: AuthUser, filter: PortalListTicketsInput): Promise<PortalTicketPage> {
    const own: Prisma.TicketWhereInput = { requesterId: user.id };
    const where: Prisma.TicketWhereInput = {
      ...own,
      ...ticketSearchWhere(filter.search),
      ...(filter.category ? { status: { category: filter.category } } : {}),
    };
    const count = (categories: TicketStatusCategory[]) =>
      this.prisma.ticket.count({ where: { ...own, status: { category: { in: categories } } } });
    const [rows, total, active, waiting, resolved] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        select: ticketSelect,
        orderBy: { lastActivityAt: 'desc' },
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.ticket.count({ where }),
      count(['OPEN', 'IN_PROGRESS', 'WAITING_REQUESTER']),
      count(['WAITING_REQUESTER']),
      count(['RESOLVED']),
    ]);
    const now = new Date();
    return {
      items: rows.map((row) => toTicketView(row, now)),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: { active, waiting, resolved },
    };
  }

  async get(user: Pick<AuthUser, 'id'>, id: string): Promise<PortalTicketDetail> {
    const row = await this.findOwn(user, id);
    const [events, flow] = await Promise.all([
      this.prisma.ticketEvent.findMany({
        where: { ticketId: id, type: { in: [...PUBLIC_EVENT_TYPES] } },
        select: eventSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.settings.getTicketFlow(),
    ]);
    const reopenUntil =
      row.status.category === 'CLOSED' && row.closedAt
        ? new Date(row.closedAt.getTime() + flow.reopenDays * 86_400_000)
        : null;
    return {
      ...toTicketView(row),
      events,
      reopenUntil,
      canReopen: reopenUntil !== null && reopenUntil.getTime() >= Date.now(),
    };
  }

  /** H09: nasce "Aberto", vinculado ao cliente do requisitante. */
  async create(user: AuthUser, input: PortalCreateTicketInput): Promise<TicketView> {
    if (!user.clientId) {
      throw new UnprocessableEntityException({
        code: 'NO_CLIENT',
        message: 'Sua conta não está vinculada a um cliente. Fale com o suporte.',
      });
    }
    const open = await this.statuses.first('OPEN');
    const row = await this.prisma.ticket.create({
      data: { ...input, clientId: user.clientId, requesterId: user.id, statusId: open.id },
      select: ticketSelect,
    });
    await this.notifier.notify({ kind: 'opened', ticketId: row.id, actorId: null });
    return toTicketView(row);
  }

  /** H11: "Aguardando retorno" (ou Resolvido) volta para "Em atendimento". */
  async reply(
    user: Pick<AuthUser, 'id'>,
    id: string,
    input: ReplyInput,
    origin: RequesterOrigin = WEB,
  ): Promise<PortalTicketDetail> {
    const row = await this.findOwn(user, id);
    if (row.status.category === 'CLOSED') {
      throw new UnprocessableEntityException({
        code: 'TICKET_CLOSED',
        message: 'Este chamado está fechado. Reabra-o para responder.',
      });
    }
    const now = new Date();
    const back = row.status.category === 'WAITING_REQUESTER' || row.status.category === 'RESOLVED';
    const target = back ? await this.statuses.first('IN_PROGRESS') : null;
    const eventId = await this.prisma.$transaction(async (tx) => {
      const event = await tx.ticketEvent.create({
        data: {
          ticketId: id,
          authorId: user.id,
          type: 'REPLY',
          channel: origin.channel,
          emailMessageId: origin.emailMessageId,
          body: input.body,
        },
      });
      if (target) {
        await tx.ticketEvent.create({
          data: {
            ticketId: id,
            authorId: user.id,
            type: 'CHANGE',
            changes: [{ field: 'status', from: row.status.name, to: target.name }],
          },
        });
      }
      await tx.ticket.update({
        where: { id },
        data: {
          lastActivityAt: now,
          lastRequesterActivityAt: now,
          automationStage: 0,
          version: { increment: 1 },
          ...(target
            ? { statusId: target.id, ...transition(row, row.status.category, target.category, now) }
            : {}),
        },
      });
      return event.id;
    });
    await this.notifier.notify({
      kind: 'requesterReplied',
      ticketId: id,
      eventId,
      actorId: user.id,
    });
    return this.get(user, id);
  }

  /** H12: fecha e congela o tempo de resolução. */
  async close(user: AuthUser, id: string): Promise<PortalTicketDetail> {
    const row = await this.findOwn(user, id);
    if (row.status.category === 'CLOSED') {
      throw new UnprocessableEntityException({
        code: 'TICKET_CLOSED',
        message: 'Este chamado já está fechado.',
      });
    }
    const closed = await this.statuses.first('CLOSED');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.ticketEvent.create({
        data: {
          ticketId: id,
          authorId: user.id,
          type: 'CHANGE',
          changes: [{ field: 'status', from: row.status.name, to: closed.name }],
        },
      }),
      this.prisma.ticket.update({
        where: { id },
        data: {
          statusId: closed.id,
          lastActivityAt: now,
          lastRequesterActivityAt: now,
          version: { increment: 1 },
          ...transition(row, row.status.category, 'CLOSED', now),
        },
      }),
    ]);
    await this.notifier.notify({ kind: 'statusChanged', ticketId: id, actorId: user.id });
    return this.get(user, id);
  }

  /** H12: só dentro do prazo (padrão 7 dias); volta ao status inicial e avisa o analista. */
  async reopen(
    user: Pick<AuthUser, 'id'>,
    id: string,
    input: ReopenInput,
    origin: RequesterOrigin = WEB,
  ): Promise<PortalTicketDetail> {
    const row = await this.findOwn(user, id);
    if (row.status.category !== 'CLOSED') {
      throw new UnprocessableEntityException({
        code: 'TICKET_NOT_CLOSED',
        message: 'Este chamado não está fechado.',
      });
    }
    const { reopenDays } = await this.settings.getTicketFlow();
    if (!row.closedAt || Date.now() - row.closedAt.getTime() > reopenDays * 86_400_000) {
      throw new UnprocessableEntityException({
        code: 'REOPEN_EXPIRED',
        message: `Este chamado foi fechado há mais de ${reopenDays} dias. Abra um novo chamado.`,
      });
    }
    const open = await this.statuses.first('OPEN');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.ticketEvent.create({
        data: {
          ticketId: id,
          authorId: user.id,
          type: 'REPLY',
          channel: origin.channel,
          emailMessageId: origin.emailMessageId,
          // Por e-mail, a própria resposta é o motivo (H13).
          body:
            origin.channel === 'EMAIL' ? input.reason : `Chamado reaberto. Motivo: ${input.reason}`,
        },
      }),
      this.prisma.ticketEvent.create({
        data: {
          ticketId: id,
          authorId: user.id,
          type: 'CHANGE',
          changes: [{ field: 'status', from: row.status.name, to: open.name }],
        },
      }),
      this.prisma.ticket.update({
        where: { id },
        data: {
          statusId: open.id,
          lastActivityAt: now,
          lastRequesterActivityAt: now,
          automationStage: 0,
          version: { increment: 1 },
          ...transition(row, 'CLOSED', 'OPEN', now),
        },
      }),
    ]);
    await this.notifier.notify({
      kind: 'reopened',
      ticketId: id,
      reason: input.reason,
      actorId: user.id,
    });
    return this.get(user, id);
  }

  private async findOwn(user: Pick<AuthUser, 'id'>, id: string) {
    const row = await this.prisma.ticket.findFirst({
      where: { id, requesterId: user.id },
      select: ticketSelect,
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }
}
