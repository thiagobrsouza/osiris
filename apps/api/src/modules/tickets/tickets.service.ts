import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma, TicketStatus } from '../../generated/prisma/client';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  assertInScope,
  clientWhere,
  ClientScopeService,
  NOT_FOUND_MESSAGE,
  type ClientScope,
} from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { protocol, transition } from './ticket-lifecycle';
import { TicketNotifier, type TicketNotice } from './ticket-notifier.service';
import { ticketSearchWhere } from './ticket-search';
import { TicketStatusesService } from './ticket-statuses.service';
import {
  eventSelect,
  ticketSelect,
  toTicketView,
  type TicketEventView,
  type TicketRow,
  type TicketView,
  assetLabel,
} from './ticket-view';
import type {
  AssigneeOptionsInput,
  CreateTicketInput,
  ListTicketsInput,
  TicketEventInput,
  UpdateTicketInput,
} from './tickets.schemas';

export interface TicketDetail extends TicketView {
  events: TicketEventView[];
}

export interface TicketQueuePage extends Page<TicketView> {
  /** Topo da fila (H14). */
  totals: { queue: number; inProgress: number; waiting: number };
}

export interface Change {
  field: 'subject' | 'priority' | 'status' | 'client' | 'requester' | 'assignee' | 'asset';
  from: string | null;
  to: string | null;
}

/** Ações de token de API ficam sem autor (o token não é uma pessoa). */
const authorOf = (user: AuthUser) => (user.apiToken ? null : user.id);

/** H14–H15: chamados vistos pelos usuários internos, sempre no escopo de clientes. */
@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly statuses: TicketStatusesService,
    private readonly audit: AuditService,
    private readonly notifier: TicketNotifier,
  ) {}

  async list(user: AuthUser, filter: ListTicketsInput): Promise<TicketQueuePage> {
    const scope = await this.scopes.forUser(user);
    const base = clientWhere(scope) as Prisma.TicketWhereInput;
    const where: Prisma.TicketWhereInput = {
      AND: [
        base,
        ticketSearchWhere(filter.search),
        filter.statusId ? { statusId: filter.statusId } : {},
        filter.category ? { status: { category: filter.category } } : {},
        filter.priority ? { priority: filter.priority } : {},
        filter.clientId ? { clientId: filter.clientId } : {},
        filter.assigneeId ? { assigneeId: filter.assigneeId } : {},
        filter.assigned === 'me' ? { assigneeId: user.id } : {},
        filter.assigned === 'none' ? { assigneeId: null } : {},
      ],
    };
    const count = (categories: TicketStatus['category'][]) =>
      this.prisma.ticket.count({
        where: { AND: [base, { status: { category: { in: categories } } }] },
      });
    const [rows, total, queue, inProgress, waiting] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        select: ticketSelect,
        orderBy: [{ [filter.sort]: filter.order }, { number: 'desc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.ticket.count({ where }),
      count(['OPEN', 'IN_PROGRESS', 'WAITING_REQUESTER']),
      count(['IN_PROGRESS']),
      count(['WAITING_REQUESTER']),
    ]);
    const now = new Date();
    return {
      items: rows.map((row) => toTicketView(row, now)),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: { queue, inProgress, waiting },
    };
  }

  async get(user: AuthUser, id: string): Promise<TicketDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    const events = await this.prisma.ticketEvent.findMany({
      where: { ticketId: id },
      select: eventSelect,
      orderBy: { createdAt: 'asc' },
    });
    return { ...toTicketView(row), events };
  }

  /** H14: abre em nome de um requisitante do cliente; ele recebe a confirmação. */
  async create(user: AuthUser, input: CreateTicketInput): Promise<TicketView> {
    const scope = await this.scopes.forUser(user);
    assertInScope(scope, input.clientId);
    await this.assertRequester(input.clientId, input.requesterId);
    if (input.assigneeId) await this.assertAssignee(input.clientId, input.assigneeId);
    if (input.assetId) await this.assertAsset(input.clientId, input.assetId);
    const open = await this.statuses.first('OPEN');
    const row = await this.prisma.ticket.create({
      data: {
        ...input,
        assigneeId: input.assigneeId ?? null,
        assetId: input.assetId ?? null,
        statusId: open.id,
      },
      select: ticketSelect,
    });
    await this.notifier.notify({ kind: 'opened', ticketId: row.id, actorId: user.id });
    if (row.assignee) {
      await this.notifier.notify({ kind: 'assigned', ticketId: row.id, actorId: user.id });
    }
    return toTicketView(row);
  }

  /** H15: alterações com histórico (de → para) e controle por versão. */
  async update(user: AuthUser, id: string, input: UpdateTicketInput): Promise<TicketDetail> {
    const scope = await this.scopes.forUser(user);
    const row = await this.findInScope(scope, id);
    if (row.version !== input.version) throw this.conflict();

    const clientId = input.clientId ?? row.client.id;
    const changes: Change[] = [];
    const data: Prisma.TicketUncheckedUpdateInput = {};
    const notices: TicketNotice[] = [];
    const now = new Date();

    if (input.subject !== undefined && input.subject !== row.subject) {
      changes.push({ field: 'subject', from: row.subject, to: input.subject });
      data.subject = input.subject;
    }
    if (input.priority !== undefined && input.priority !== row.priority) {
      changes.push({ field: 'priority', from: row.priority, to: input.priority });
      data.priority = input.priority;
    }
    if (clientId !== row.client.id) {
      assertInScope(scope, clientId);
      const client = await this.prisma.client.findUniqueOrThrow({ where: { id: clientId } });
      changes.push({ field: 'client', from: row.client.name, to: client.name });
      data.clientId = clientId;
      if (!input.requesterId || input.requesterId === row.requester.id) {
        throw new UnprocessableEntityException({
          code: 'VALIDATION',
          message: 'Escolha um requisitante do novo cliente.',
          fields: [{ field: 'requesterId', message: 'Escolha um requisitante do novo cliente.' }],
        });
      }
    }
    if (input.requesterId !== undefined && input.requesterId !== row.requester.id) {
      const requester = await this.assertRequester(clientId, input.requesterId);
      changes.push({ field: 'requester', from: row.requester.name, to: requester.name });
      data.requesterId = requester.id;
    }
    const assigneeId =
      input.assigneeId === undefined ? (row.assignee?.id ?? null) : input.assigneeId;
    if (assigneeId !== (row.assignee?.id ?? null)) {
      const assignee = assigneeId ? await this.assertAssignee(clientId, assigneeId) : null;
      changes.push({
        field: 'assignee',
        from: row.assignee?.name ?? null,
        to: assignee?.name ?? null,
      });
      data.assigneeId = assigneeId;
      if (assignee) notices.push({ kind: 'assigned', ticketId: id, actorId: user.id });
    } else if (assigneeId && clientId !== row.client.id) {
      await this.assertAssignee(clientId, assigneeId);
    }
    // Ativo precisa ser do cliente do chamado: ao trocar o cliente sem escolher outro, o vínculo sai.
    const assetId =
      input.assetId !== undefined
        ? input.assetId
        : clientId !== row.client.id
          ? null
          : (row.asset?.id ?? null);
    if (assetId !== (row.asset?.id ?? null)) {
      const asset = assetId ? await this.assertAsset(clientId, assetId) : null;
      changes.push({
        field: 'asset',
        from: row.asset ? assetLabel(row.asset) : null,
        to: asset ? assetLabel(asset) : null,
      });
      data.assetId = assetId;
    }
    if (input.statusId !== undefined && input.statusId !== row.status.id) {
      const status = await this.prisma.ticketStatus.findUnique({ where: { id: input.statusId } });
      if (!status || !status.active) {
        throw new UnprocessableEntityException({
          code: 'VALIDATION',
          message: 'Status inválido.',
          fields: [{ field: 'statusId', message: 'Status inválido.' }],
        });
      }
      changes.push({ field: 'status', from: row.status.name, to: status.name });
      Object.assign(
        data,
        { statusId: status.id },
        transition(row, row.status.category, status.category, now),
      );
      notices.push({ kind: 'statusChanged', ticketId: id, actorId: user.id });
    }

    if (changes.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.ticket.updateMany({
          where: { id, version: input.version },
          data: {
            ...data,
            lastActivityAt: now,
            version: { increment: 1 },
          } as Prisma.TicketUncheckedUpdateManyInput,
        });
        if (updated.count === 0) throw this.conflict();
        await tx.ticketEvent.create({
          data: {
            ticketId: id,
            authorId: authorOf(user),
            type: 'CHANGE',
            changes: changes as unknown as Prisma.InputJsonArray,
          },
        });
      });
      for (const notice of notices) await this.notifier.notify(notice);
    }
    return this.get(user, id);
  }

  /** H15: resposta pública (e-mail ao requisitante) ou nota interna. */
  async addEvent(user: AuthUser, id: string, input: TicketEventInput): Promise<TicketDetail> {
    await this.findInScope(await this.scopes.forUser(user), id);
    const now = new Date();
    const public_ = input.type === 'REPLY';
    const event = await this.prisma.$transaction(async (tx) => {
      const created = await tx.ticketEvent.create({
        data: {
          ticketId: id,
          authorId: authorOf(user),
          type: input.type,
          channel: 'WEB',
          body: input.body,
        },
      });
      await tx.ticket.update({
        where: { id },
        data: {
          lastActivityAt: now,
          version: { increment: 1 },
          ...(public_ ? { automationStage: 0 } : {}),
        },
      });
      return created;
    });
    if (public_)
      await this.notifier.notify({
        kind: 'publicReply',
        ticketId: id,
        eventId: event.id,
        actorId: user.id,
      });
    return this.get(user, id);
  }

  /** H15: remove o chamado e o histórico; a exclusão fica na auditoria. */
  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.ticket.delete({ where: { id } });
    await this.audit.record({
      actorId: user.id,
      actorType: 'USER',
      action: 'ticket.deleted',
      entity: 'Ticket',
      entityId: id,
      ip,
      summary: { protocol: protocol(row.number), clientId: row.client.id },
    });
  }

  /** Analistas que podem receber o chamado: internos ativos com acesso ao cliente (H15). */
  async assigneeOptions(user: AuthUser, input: AssigneeOptionsInput) {
    assertInScope(await this.scopes.forUser(user), input.clientId);
    return this.prisma.user.findMany({
      where: { ...this.assigneeWhere(input.clientId) },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  statusOptions() {
    return this.statuses.list();
  }

  private assigneeWhere(clientId: string): Prisma.UserWhereInput {
    return {
      status: 'ACTIVE',
      role: { in: ['ADMIN', 'MANAGER', 'ANALYST'] },
      OR: [{ role: 'ADMIN' }, { allClients: true }, { clients: { some: { clientId } } }],
    };
  }

  /** Ativo do mesmo cliente e não arquivado. */
  private async assertAsset(clientId: string, assetId: string) {
    const asset = await this.prisma.asset.findFirst({
      where: { id: assetId, clientId, archivedAt: null },
      select: { id: true, number: true, name: true },
    });
    if (!asset) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: 'Escolha um ativo do cliente do chamado.',
        fields: [{ field: 'assetId', message: 'Escolha um ativo do cliente do chamado.' }],
      });
    }
    return asset;
  }

  private async assertAssignee(clientId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, ...this.assigneeWhere(clientId) },
      select: { id: true, name: true },
    });
    if (!user) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: 'Escolha um analista associado ao cliente do chamado.',
        fields: [
          { field: 'assigneeId', message: 'Escolha um analista associado ao cliente do chamado.' },
        ],
      });
    }
    return user;
  }

  private async assertRequester(clientId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, clientId, role: 'REQUESTER', status: { in: ['ACTIVE', 'PENDING'] } },
      select: { id: true, name: true },
    });
    if (!user) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: 'Escolha um requisitante ativo deste cliente.',
        fields: [{ field: 'requesterId', message: 'Escolha um requisitante ativo deste cliente.' }],
      });
    }
    return user;
  }

  private conflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: 'Outro usuário alterou este chamado. Recarregue antes de salvar.',
    });
  }

  private async findInScope(scope: ClientScope, id: string): Promise<TicketRow> {
    const row = await this.prisma.ticket.findFirst({
      where: { id, ...(clientWhere(scope) as Prisma.TicketWhereInput) },
      select: ticketSelect,
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }
}
