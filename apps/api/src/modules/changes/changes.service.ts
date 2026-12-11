import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  ClientScopeService,
  clientWhere,
  NOT_FOUND_MESSAGE,
  type ClientScope,
} from '../../common/auth/client-scope';
import type { Page } from '../../common/http/pagination';
import { skipTake } from '../../common/http/pagination';
import { randomToken, sha256 } from '../../common/security/crypto';
import type { ChangeStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Mailer } from '../notifications/mailer';
import { changeApprovalEmail } from '../notifications/templates';
import { protocol } from '../tickets/ticket-lifecycle';
import type {
  CreateChangeInput,
  DecisionInput,
  ListChangesInput,
  NoteInput,
  UpdateChangeInput,
} from './changes.schemas';

export function changeCode(number: number): string {
  return `GMUD-${number}`;
}

export const RISK_LABEL = {
  LOW: 'Baixo',
  MEDIUM: 'Médio',
  HIGH: 'Alto',
  CRITICAL: 'Crítico',
} as const;

const SCHEDULED: ChangeStatus[] = ['PLANNED', 'AWAITING_APPROVAL', 'APPROVED'];
const EDITABLE: ChangeStatus[] = ['PLANNED', 'AWAITING_APPROVAL'];

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const time = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** "09/12/2026, 22:00 às 23:30" (ou com as duas datas, se mudar de dia). */
export function windowText(startsAt: Date, endsAt: Date): string {
  return day.format(startsAt) === day.format(endsAt)
    ? `${dateTime.format(startsAt)} às ${time.format(endsAt)}`
    : `${dateTime.format(startsAt)} até ${dateTime.format(endsAt)}`;
}

const listSelect = {
  id: true,
  number: true,
  title: true,
  risk: true,
  status: true,
  approvalRequired: true,
  startsAt: true,
  endsAt: true,
  approvedAt: true,
  createdAt: true,
  updatedAt: true,
  clientId: true,
  client: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
  approver: { select: { id: true, name: true } },
  _count: { select: { tickets: true } },
} satisfies Prisma.ChangeSelect;

type ListRow = Prisma.ChangeGetPayload<{ select: typeof listSelect }>;

export interface ChangeView {
  id: string;
  code: string;
  title: string;
  client: { id: string; name: string };
  owner: { id: string; name: string };
  approver: { id: string; name: string } | null;
  risk: keyof typeof RISK_LABEL;
  status: ChangeStatus;
  approvalRequired: boolean;
  startsAt: string;
  endsAt: string;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  ticketCount: number;
}

export interface ChangeDetail extends ChangeView {
  description: string;
  tickets: Array<{
    id: string;
    protocol: string;
    subject: string;
    status: { name: string; category: string };
  }>;
  events: Array<{
    id: string;
    action: string;
    body: string | null;
    author: string | null;
    createdAt: string;
  }>;
  /** Ações possíveis agora (a API confere de novo em cada uma). */
  can: {
    edit: boolean;
    requestApproval: boolean;
    registerApproval: boolean;
    execute: boolean;
    cancel: boolean;
  };
}

export interface ChangeTotals {
  scheduled: number;
  awaitingApproval: number;
  ready: number;
  highRisk: number;
}

function toView(row: ListRow): ChangeView {
  return {
    id: row.id,
    code: changeCode(row.number),
    title: row.title,
    client: row.client,
    owner: row.owner,
    approver: row.approver,
    risk: row.risk,
    status: row.status,
    approvalRequired: row.approvalRequired,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ticketCount: row._count.tickets,
  };
}

/** Pode executar: aprovada, ou planejada sem exigência de aprovação (H27). */
function executable(row: { status: ChangeStatus; approvalRequired: boolean }): boolean {
  return row.status === 'APPROVED' || (row.status === 'PLANNED' && !row.approvalRequired);
}

function invalid(field: string, message: string, code = 'VALIDATION') {
  return new UnprocessableEntityException({ code, message, fields: [{ field, message }] });
}

function transition(message: string, code = 'INVALID_TRANSITION') {
  return new UnprocessableEntityException({ code, message });
}

type Actor = { id: string | null; name: string; via: 'internal' | 'portal' | 'link' };

/** H27: GMUDs, sempre no escopo de clientes do usuário (404 fora dele). */
@Injectable()
export class ChangesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
    private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async list(
    user: AuthUser,
    input: ListChangesInput,
  ): Promise<Page<ChangeView> & { totals: ChangeTotals }> {
    const scope = await this.scopes.forUser(user);
    const inScope = clientWhere(scope) as Prisma.ChangeWhereInput;
    const and: Prisma.ChangeWhereInput[] = [inScope];
    if (input.status) and.push({ status: input.status });
    if (input.risk) and.push({ risk: input.risk });
    if (input.clientId) and.push({ clientId: input.clientId });
    if (input.search) {
      const term = input.search;
      const code = /^(?:gmud-?)?(\d+)$/i.exec(term);
      and.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { client: { name: { contains: term, mode: 'insensitive' } } },
          ...(code ? [{ number: Number(code[1]) }] : []),
        ],
      });
    }
    const where: Prisma.ChangeWhereInput = { AND: and };
    const scheduled = { ...inScope, status: { in: SCHEDULED } };
    const [rows, total, scheduledCount, awaiting, ready, highRisk] = await Promise.all([
      this.prisma.change.findMany({
        where,
        select: listSelect,
        orderBy: [{ startsAt: input.dir }, { number: input.dir }],
        ...skipTake(input.page, input.pageSize),
      }),
      this.prisma.change.count({ where }),
      this.prisma.change.count({ where: scheduled }),
      this.prisma.change.count({ where: { ...inScope, status: 'AWAITING_APPROVAL' } }),
      this.prisma.change.count({
        where: {
          ...inScope,
          OR: [{ status: 'APPROVED' }, { status: 'PLANNED', approvalRequired: false }],
        },
      }),
      this.prisma.change.count({ where: { ...scheduled, risk: { in: ['HIGH', 'CRITICAL'] } } }),
    ]);
    return {
      items: rows.map(toView),
      page: input.page,
      pageSize: input.pageSize,
      total,
      totals: { scheduled: scheduledCount, awaitingApproval: awaiting, ready, highRisk },
    };
  }

  async get(user: AuthUser, id: string): Promise<ChangeDetail> {
    await this.findInScope(await this.scopes.forUser(user), id);
    return this.detail(id);
  }

  async create(user: AuthUser, input: CreateChangeInput, ip?: string): Promise<ChangeDetail> {
    const scope = await this.scopes.forUser(user);
    await this.assertClient(scope, input.clientId);
    await this.assertOwner(input.clientId, input.ownerId);
    const approver = input.approverId
      ? await this.assertApprover(input.clientId, input.approverId)
      : null;
    const ticketIds = await this.assertTickets(input.clientId, input.ticketIds ?? []);
    const token = approver ? randomToken() : null;

    const row = await this.prisma.change.create({
      data: {
        clientId: input.clientId,
        ownerId: input.ownerId,
        approverId: approver?.id ?? null,
        title: input.title,
        description: input.description,
        risk: input.risk,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        status: approver ? 'AWAITING_APPROVAL' : 'PLANNED',
        approvalRequired: !!approver,
        approvalTokenHash: token ? sha256(token) : null,
        approvalTokenExpiresAt: token ? new Date(input.endsAt) : null,
        tickets: { create: ticketIds.map((ticketId) => ({ ticketId })) },
        events: {
          create: [
            { authorId: user.id, action: 'created', body: null },
            ...(approver
              ? [{ authorId: user.id, action: 'approval_requested', body: approver.name }]
              : []),
          ],
        },
      },
      select: { id: true, number: true },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'change.created',
      entity: 'change',
      entityId: row.id,
      summary: `${changeCode(row.number)} criada`,
      ip,
    });
    if (approver && token) await this.sendApprovalRequest(row.id, token);
    return this.detail(row.id);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateChangeInput,
    ip?: string,
  ): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    if (!EDITABLE.includes(row.status)) {
      throw transition(
        'Só GMUDs planejadas ou aguardando aprovação podem ser editadas.',
        'CHANGE_LOCKED',
      );
    }
    const startsAt = input.startsAt ? new Date(input.startsAt) : row.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : row.endsAt;
    if (endsAt <= startsAt) throw invalid('endsAt', 'O fim precisa ser depois do início.');
    if (input.ownerId && input.ownerId !== row.ownerId) {
      await this.assertOwner(row.clientId, input.ownerId);
    }

    const labels: Record<string, string> = {
      title: 'título',
      ownerId: 'responsável',
      startsAt: 'início',
      endsAt: 'fim',
      risk: 'risco',
      description: 'descrição',
    };
    const current: Record<string, string> = {
      title: row.title,
      ownerId: row.ownerId,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      risk: row.risk,
      description: row.description,
    };
    const changed = Object.entries(input)
      .filter(([key, value]) => {
        if (value === undefined) return false;
        const next = key === 'startsAt' || key === 'endsAt' ? new Date(value).toISOString() : value;
        return next !== current[key];
      })
      .map(([key]) => key);
    if (changed.length === 0) return this.detail(id);

    await this.prisma.change.update({
      where: { id },
      data: {
        ...input,
        startsAt,
        endsAt,
        // O link de aprovação vale até o fim da janela.
        ...(row.approvalTokenHash ? { approvalTokenExpiresAt: endsAt } : {}),
        events: {
          create: {
            authorId: user.id,
            action: 'updated',
            body: changed.map((k) => labels[k]).join(', '),
          },
        },
      },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'change.updated',
      entity: 'change',
      entityId: id,
      summary: `${changeCode(row.number)} editada (${changed.map((k) => labels[k]).join(', ')})`,
      ip,
    });
    return this.detail(id);
  }

  /** "Solicitar aprovação de requisitante": Planejada → Aguardando aprovação + e-mail. */
  async requestApproval(
    user: AuthUser,
    id: string,
    approverId: string,
    ip?: string,
  ): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    if (row.status !== 'PLANNED') {
      throw transition('Só GMUDs planejadas podem pedir aprovação.');
    }
    const approver = await this.assertApprover(row.clientId, approverId);
    const token = randomToken();
    await this.prisma.change.update({
      where: { id },
      data: {
        status: 'AWAITING_APPROVAL',
        approvalRequired: true,
        approverId: approver.id,
        approvedAt: null,
        approvalTokenHash: sha256(token),
        approvalTokenExpiresAt: row.endsAt,
        events: {
          create: { authorId: user.id, action: 'approval_requested', body: approver.name },
        },
      },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'change.approval_requested',
      entity: 'change',
      entityId: id,
      summary: `${changeCode(row.number)}: aprovação pedida`,
      ip,
    });
    await this.sendApprovalRequest(id, token);
    return this.detail(id);
  }

  /** "Registrar aprovação" (aprovação obtida fora do sistema, ex.: por telefone). */
  async registerApproval(
    user: AuthUser,
    id: string,
    input: NoteInput,
    ip?: string,
  ): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    if (!row.approvalRequired) throw transition('Esta GMUD não exige aprovação.');
    if (!EDITABLE.includes(row.status)) {
      throw transition('Só GMUDs planejadas ou aguardando aprovação podem ser aprovadas.');
    }
    const who = row.approver?.name ?? 'requisitante';
    await this.applyDecision(
      row,
      { id: user.id, name: user.name, via: 'internal' },
      { decision: 'approve', reason: input.note },
      `Aprovação de ${who} registrada por ${user.name}`,
    );
    await this.audit.record({
      actorId: user.id,
      action: 'change.approved',
      entity: 'change',
      entityId: id,
      summary: `${changeCode(row.number)}: aprovação registrada`,
      ip,
    });
    return this.detail(id);
  }

  async execute(user: AuthUser, id: string, input: NoteInput, ip?: string): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    if (row.status === 'AWAITING_APPROVAL' || (row.status === 'PLANNED' && row.approvalRequired)) {
      throw transition('A GMUD precisa ser aprovada antes da execução.', 'APPROVAL_PENDING');
    }
    if (!executable(row)) throw transition('Esta GMUD não pode mais ser executada.');
    await this.setStatus(user, row, 'EXECUTED', 'executed', input.note ?? null, ip);
    return this.detail(id);
  }

  async cancel(user: AuthUser, id: string, input: NoteInput, ip?: string): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    if (!SCHEDULED.includes(row.status)) throw transition('Esta GMUD já foi encerrada.');
    await this.setStatus(user, row, 'CANCELED', 'canceled', input.note ?? null, ip);
    return this.detail(id);
  }

  async linkTickets(
    user: AuthUser,
    id: string,
    ticketIds: string[],
    ip?: string,
  ): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    const valid = await this.assertTickets(row.clientId, ticketIds);
    const existing = new Set(row.tickets.map((t) => t.ticketId));
    const fresh = valid.filter((t) => !existing.has(t));
    if (fresh.length > 0) {
      const tickets = await this.prisma.ticket.findMany({
        where: { id: { in: fresh } },
        select: { number: true },
        orderBy: { number: 'asc' },
      });
      await this.prisma.change.update({
        where: { id },
        data: {
          tickets: { create: fresh.map((ticketId) => ({ ticketId })) },
          events: {
            create: {
              authorId: user.id,
              action: 'ticket_linked',
              body: tickets.map((t) => protocol(t.number)).join(', '),
            },
          },
        },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'change.tickets_linked',
        entity: 'change',
        entityId: id,
        summary: `${changeCode(row.number)}: ${fresh.length} chamado(s) relacionado(s)`,
        ip,
      });
    }
    return this.detail(id);
  }

  async unlinkTicket(
    user: AuthUser,
    id: string,
    ticketId: string,
    ip?: string,
  ): Promise<ChangeDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    const link = await this.prisma.changeTicket.findUnique({
      where: { changeId_ticketId: { changeId: id, ticketId } },
      select: { ticket: { select: { number: true } } },
    });
    if (!link) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    await this.prisma.$transaction([
      this.prisma.changeTicket.delete({ where: { changeId_ticketId: { changeId: id, ticketId } } }),
      this.prisma.changeEvent.create({
        data: {
          changeId: id,
          authorId: user.id,
          action: 'ticket_unlinked',
          body: protocol(link.ticket.number),
        },
      }),
    ]);
    await this.audit.record({
      actorId: user.id,
      action: 'change.ticket_unlinked',
      entity: 'change',
      entityId: id,
      summary: `${changeCode(row.number)}: ${protocol(link.ticket.number)} desvinculado`,
      ip,
    });
    return this.detail(id);
  }

  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.change.delete({ where: { id } });
    await this.audit.record({
      actorId: user.id,
      action: 'change.deleted',
      entity: 'change',
      entityId: id,
      summary: `${changeCode(row.number)} excluída`,
      ip,
    });
  }

  /** Para o dashboard: próximas GMUDs (ainda não encerradas, janela não terminada). */
  async upcoming(user: AuthUser, now: Date, take: number) {
    const scope = await this.scopes.forUser(user);
    const where: Prisma.ChangeWhereInput = {
      ...(clientWhere(scope) as Prisma.ChangeWhereInput),
      status: { in: SCHEDULED },
      endsAt: { gte: now },
    };
    const weekEnd = new Date(now.getTime() + 7 * 86_400_000);
    const [rows, pending, week, weekAwaiting] = await Promise.all([
      this.prisma.change.findMany({
        where,
        select: listSelect,
        orderBy: [{ startsAt: 'asc' }, { number: 'asc' }],
        take,
      }),
      this.prisma.change.count({ where }),
      this.prisma.change.count({ where: { ...where, startsAt: { lte: weekEnd } } }),
      this.prisma.change.count({
        where: { ...where, startsAt: { lte: weekEnd }, status: 'AWAITING_APPROVAL' },
      }),
    ]);
    return { items: rows.map(toView), pending, week, weekAwaiting };
  }

  // ---------- aprovação pelo requisitante (portal e link) ----------

  /** Portal: pedidos de aprovação aguardando o requisitante. */
  async pendingFor(user: AuthUser): Promise<ChangeDetail[]> {
    const rows = await this.prisma.change.findMany({
      where: { approverId: user.id, status: 'AWAITING_APPROVAL' },
      select: { id: true },
      orderBy: { startsAt: 'asc' },
    });
    return Promise.all(rows.map((r) => this.detail(r.id, { forRequester: true })));
  }

  async decideAsRequester(user: AuthUser, id: string, input: DecisionInput): Promise<void> {
    const row = await this.prisma.change.findFirst({
      where: { id, approverId: user.id },
      select: this.rowSelect,
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    if (row.status !== 'AWAITING_APPROVAL') {
      throw transition('Este pedido de aprovação já foi respondido.', 'APPROVAL_CLOSED');
    }
    await this.applyDecision(row, { id: user.id, name: user.name, via: 'portal' }, input);
  }

  /** Link do e-mail: devolve o resumo para a tela de decisão. */
  async checkToken(token: string): Promise<ChangeDetail> {
    const row = await this.byToken(token);
    return this.detail(row.id, { forRequester: true });
  }

  async decideByToken(token: string, input: DecisionInput): Promise<void> {
    const row = await this.byToken(token);
    await this.applyDecision(
      row,
      { id: row.approverId, name: row.approver?.name ?? 'Requisitante', via: 'link' },
      input,
    );
  }

  // ---------- apoio ----------

  private readonly rowSelect = {
    id: true,
    number: true,
    clientId: true,
    ownerId: true,
    approverId: true,
    title: true,
    description: true,
    risk: true,
    status: true,
    approvalRequired: true,
    startsAt: true,
    endsAt: true,
    approvalTokenHash: true,
    approvalTokenExpiresAt: true,
    approver: { select: { name: true } },
    tickets: { select: { ticketId: true } },
  } satisfies Prisma.ChangeSelect;

  private async byToken(token: string) {
    const row = await this.prisma.change.findUnique({
      where: { approvalTokenHash: sha256(token) },
      select: this.rowSelect,
    });
    if (
      !row ||
      row.status !== 'AWAITING_APPROVAL' ||
      !row.approvalTokenExpiresAt ||
      row.approvalTokenExpiresAt <= new Date()
    ) {
      throw new UnprocessableEntityException({
        code: 'APPROVAL_LINK_INVALID',
        message: 'Este link de aprovação não vale mais. O pedido pode já ter sido respondido.',
      });
    }
    return row;
  }

  /** Aprovar → Aprovada; recusar → volta a Planejada com o motivo no histórico. Link invalidado. */
  private async applyDecision(
    row: { id: string; number: number; status: ChangeStatus },
    actor: Actor,
    input: DecisionInput,
    approvedBody?: string,
  ): Promise<void> {
    const approve = input.decision === 'approve';
    const via = { internal: '', portal: ' pelo portal', link: ' pelo link do e-mail' }[actor.via];
    const body = approve
      ? [approvedBody ?? `Aprovada por ${actor.name}${via}`, input.reason]
          .filter(Boolean)
          .join(': ')
      : `Recusada por ${actor.name}${via}: ${input.reason}`;
    // updateMany com o status esperado: duas respostas simultâneas não aplicam as duas.
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.change.updateMany({
        where: { id: row.id, status: row.status },
        data: {
          status: approve ? 'APPROVED' : 'PLANNED',
          approvedAt: approve ? new Date() : null,
          approvalTokenHash: null,
          approvalTokenExpiresAt: null,
        },
      });
      if (updated.count === 0) return false;
      await tx.changeEvent.create({
        data: {
          changeId: row.id,
          authorId: actor.id,
          action: approve ? 'approved' : 'rejected',
          body,
        },
      });
      return true;
    });
    if (!result) throw transition('Este pedido de aprovação já foi respondido.', 'APPROVAL_CLOSED');
    if (actor.via !== 'internal') {
      await this.audit.record({
        actorId: actor.id,
        action: approve ? 'change.approved' : 'change.rejected',
        entity: 'change',
        entityId: row.id,
        summary: `${changeCode(row.number)} ${approve ? 'aprovada' : 'recusada'}${via}`,
      });
    }
  }

  private async setStatus(
    user: AuthUser,
    row: { id: string; number: number; status: ChangeStatus },
    status: ChangeStatus,
    action: string,
    body: string | null,
    ip?: string,
  ): Promise<void> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.change.updateMany({
        where: { id: row.id, status: row.status },
        data: { status, approvalTokenHash: null, approvalTokenExpiresAt: null },
      });
      if (result.count === 0) return false;
      await tx.changeEvent.create({ data: { changeId: row.id, authorId: user.id, action, body } });
      return true;
    });
    if (!updated) throw transition('A GMUD mudou enquanto você agia. Recarregue e tente de novo.');
    await this.audit.record({
      actorId: user.id,
      action: `change.${action}`,
      entity: 'change',
      entityId: row.id,
      summary: `${changeCode(row.number)} ${status === 'EXECUTED' ? 'executada' : 'cancelada'}`,
      ip,
    });
  }

  private async sendApprovalRequest(id: string, token: string): Promise<void> {
    const row = await this.prisma.change.findUniqueOrThrow({
      where: { id },
      select: {
        number: true,
        title: true,
        risk: true,
        startsAt: true,
        endsAt: true,
        client: { select: { name: true } },
        owner: { select: { name: true } },
        approver: { select: { name: true, email: true } },
      },
    });
    if (!row.approver?.email) return;
    const base = this.config.APP_URL.replace(/\/$/, '');
    await this.mailer.send({
      to: row.approver.email,
      ...changeApprovalEmail({
        name: row.approver.name,
        code: changeCode(row.number),
        title: row.title,
        client: row.client.name,
        window: windowText(row.startsAt, row.endsAt),
        risk: RISK_LABEL[row.risk],
        owner: row.owner.name,
        link: `${base}/change-approval?token=${encodeURIComponent(token)}`,
      }),
    });
  }

  private async detail(id: string, opts: { forRequester?: boolean } = {}): Promise<ChangeDetail> {
    const row = await this.prisma.change.findUniqueOrThrow({
      where: { id },
      select: {
        ...listSelect,
        description: true,
        tickets: {
          select: {
            ticket: {
              select: {
                id: true,
                number: true,
                subject: true,
                status: { select: { name: true, category: true } },
              },
            },
          },
          orderBy: { ticket: { number: 'asc' } },
        },
        events: {
          select: {
            id: true,
            action: true,
            body: true,
            createdAt: true,
            author: { select: { name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    const view = toView(row);
    const editable = EDITABLE.includes(row.status);
    return {
      ...view,
      description: row.description,
      // O requisitante vê o pedido, não os chamados internos nem o histórico da equipe.
      tickets: opts.forRequester
        ? []
        : row.tickets.map(({ ticket }) => ({
            id: ticket.id,
            protocol: protocol(ticket.number),
            subject: ticket.subject,
            status: ticket.status,
          })),
      events: opts.forRequester
        ? []
        : row.events.map((e) => ({
            id: e.id,
            action: e.action,
            body: e.body,
            author: e.author?.name ?? null,
            createdAt: e.createdAt.toISOString(),
          })),
      can: {
        edit: editable,
        requestApproval: row.status === 'PLANNED',
        registerApproval: editable && row.approvalRequired,
        execute: executable(row),
        cancel: SCHEDULED.includes(row.status),
      },
    };
  }

  private async findInScope(scope: ClientScope, id: string) {
    const row = await this.prisma.change.findFirst({
      where: { id, ...(clientWhere(scope) as Prisma.ChangeWhereInput) },
      select: this.rowSelect,
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }

  private async assertClient(scope: ClientScope, clientId: string): Promise<void> {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, ...(clientWhere(scope, 'id') as Prisma.ClientWhereInput) },
      select: { id: true },
    });
    if (!client) throw invalid('clientId', 'Escolha um cliente que você atende.');
  }

  private async assertOwner(clientId: string, userId: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        status: 'ACTIVE',
        role: { in: ['ADMIN', 'MANAGER', 'ANALYST'] },
        OR: [{ role: 'ADMIN' }, { allClients: true }, { clients: { some: { clientId } } }],
      },
      select: { id: true },
    });
    if (!user) throw invalid('ownerId', 'Escolha um analista associado ao cliente.');
  }

  private async assertApprover(clientId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, clientId, role: 'REQUESTER', status: { in: ['ACTIVE', 'PENDING'] } },
      select: { id: true, name: true },
    });
    if (!user) throw invalid('approverId', 'Escolha um requisitante ativo deste cliente.');
    return user;
  }

  private async assertTickets(clientId: string, ids: string[]): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const found = await this.prisma.ticket.findMany({
      where: { id: { in: unique }, clientId },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw invalid('ticketIds', 'Relacione só chamados do mesmo cliente da GMUD.');
    }
    return unique;
  }
}
