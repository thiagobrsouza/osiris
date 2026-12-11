import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma, UserStatus } from '../../generated/prisma/client';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  assertInScope,
  ClientScopeService,
  NOT_FOUND_MESSAGE,
} from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { normalizeEmail } from '../auth/auth.service';
import { InviteService } from '../auth/invite.service';
import { SessionService } from '../auth/session.service';
import type {
  CreateRequesterInput,
  ListRequestersInput,
  UpdateRequesterInput,
} from './requesters.schemas';

export interface RequesterView {
  id: string;
  clientId: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
}

const GROUPS: Record<'current' | 'inactive', UserStatus[]> = {
  current: ['ACTIVE', 'PENDING'],
  inactive: ['INACTIVE', 'ANONYMIZED'],
};

const EMAIL_TAKEN = 'Já existe um usuário com este e-mail.';

const select = {
  id: true,
  clientId: true,
  name: true,
  email: true,
  phone: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  passwordHash: true,
} satisfies Prisma.UserSelect;

type Row = Prisma.UserGetPayload<{ select: typeof select }>;

function toView({ passwordHash: _hash, clientId, ...row }: Row): RequesterView {
  return { ...row, clientId: clientId! };
}

/**
 * Registros que impedem excluir um requisitante (chamados abertos por ele...).
 * Os módulos de chamados acrescentam a contagem aqui; com uso, a orientação é inativar.
 */
export async function requesterUsage(prisma: PrismaService, userId: string): Promise<number> {
  const [tickets, assets, approvals] = await prisma.$transaction([
    prisma.ticket.count({ where: { requesterId: userId } }),
    prisma.asset.count({ where: { ownerId: userId } }),
    prisma.change.count({ where: { approverId: userId } }),
  ]);
  return tickets + assets + approvals;
}

/** H07: requisitantes de um cliente, sempre dentro do escopo do usuário (404 fora dele). */
@Injectable()
export class RequestersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly invites: InviteService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(
    user: AuthUser,
    clientId: string,
    filter: ListRequestersInput,
  ): Promise<Page<RequesterView> & { totals: { current: number; inactive: number } }> {
    await this.assertClient(user, clientId);
    const where: Prisma.UserWhereInput = {
      role: 'REQUESTER',
      clientId,
      status: filter.status ?? (filter.group ? { in: GROUPS[filter.group] } : undefined),
      ...(filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { email: { contains: filter.search.toLowerCase() } },
            ],
          }
        : {}),
    };
    const base = { role: 'REQUESTER' as const, clientId };
    const [rows, total, current, inactive] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: { ...base, status: { in: GROUPS.current } } }),
      this.prisma.user.count({ where: { ...base, status: { in: GROUPS.inactive } } }),
    ]);
    return {
      items: rows.map(toView),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: { current, inactive },
    };
  }

  async get(user: AuthUser, id: string): Promise<RequesterView> {
    return toView(await this.findInScope(user, id));
  }

  async create(
    user: AuthUser,
    clientId: string,
    input: CreateRequesterInput,
    ip?: string,
  ): Promise<RequesterView> {
    await this.assertClient(user, clientId);
    const email = normalizeEmail(input.email);
    await this.assertEmailFree(email);
    const created = await this.prisma.user.create({
      data: {
        name: input.name,
        email,
        phone: input.phone ?? null,
        role: 'REQUESTER',
        status: 'PENDING',
        clientId,
        createdById: user.id,
      },
      select,
    });
    await this.record(user.id, 'requester.created', created.id, ip, { clientId });
    if (input.sendInvite) await this.invites.send(created, user.id, ip);
    return toView(created);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateRequesterInput,
    ip?: string,
  ): Promise<RequesterView> {
    const current = await this.findInScope(user, id);
    if (current.status === 'ANONYMIZED') {
      throw new UnprocessableEntityException({
        code: 'ANONYMIZED',
        message: 'Este titular foi anonimizado e não pode ser alterado.',
      });
    }
    if (input.status === 'ACTIVE' && !current.passwordHash) {
      throw new UnprocessableEntityException({
        code: 'USER_NOT_ACTIVATED',
        message: 'Este requisitante ainda não ativou a conta. Reenvie o convite.',
        fields: [{ field: 'status', message: 'Aguardando a ativação pelo convite.' }],
      });
    }
    let email: string | undefined;
    if (input.email !== undefined) {
      email = normalizeEmail(input.email);
      if (email !== current.email) await this.assertEmailFree(email);
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { name: input.name, email, phone: input.phone, status: input.status },
      select,
    });
    if (
      (input.status === 'INACTIVE' && current.status !== 'INACTIVE') ||
      (email && email !== current.email)
    ) {
      await this.sessions.revokeAllForUser(id);
    }
    await this.record(
      user.id,
      input.status === 'INACTIVE' && current.status !== 'INACTIVE'
        ? 'requester.inactivated'
        : 'requester.updated',
      id,
      ip,
      { fields: Object.keys(input).sort() },
    );
    return toView(updated);
  }

  /** Só gerente/admin. Com chamados: bloqueado (inativar). */
  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    await this.findInScope(user, id);
    if ((await requesterUsage(this.prisma, id)) > 0) {
      throw new UnprocessableEntityException({
        code: 'REQUESTER_IN_USE',
        message: 'Este requisitante tem chamados. Inative-o em vez de excluir.',
      });
    }
    await this.prisma.user.delete({ where: { id } });
    await this.record(user.id, 'requester.deleted', id, ip);
  }

  private async assertClient(user: AuthUser, clientId: string): Promise<void> {
    assertInScope(await this.scopes.forUser(user), clientId);
    const exists = await this.prisma.client.count({ where: { id: clientId } });
    if (!exists) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
  }

  private async findInScope(user: AuthUser, id: string): Promise<Row> {
    const row = await this.prisma.user.findFirst({ where: { id, role: 'REQUESTER' }, select });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    assertInScope(await this.scopes.forUser(user), row.clientId);
    return row;
  }

  private async assertEmailFree(email: string): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_TAKEN',
        message: EMAIL_TAKEN,
        fields: [{ field: 'email', message: EMAIL_TAKEN }],
      });
    }
  }

  private record(
    actorId: string,
    action: string,
    entityId: string,
    ip?: string,
    summary?: Prisma.InputJsonObject,
  ) {
    return this.audit.record({
      actorId,
      actorType: 'USER',
      action,
      entity: 'User',
      entityId,
      ip,
      summary,
    });
  }
}
