import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma, Role, UserStatus } from '../../generated/prisma/client';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InviteService } from '../auth/invite.service';
import { normalizeEmail } from '../auth/auth.service';
import { SessionService } from '../auth/session.service';
import {
  INTERNAL_ROLES,
  type CreateUserInput,
  type ListUsersInput,
  type UpdateUserInput,
} from './users.schemas';

export interface InternalUser {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  status: UserStatus;
  allClients: boolean;
  clients: Array<{ id: string; name: string }>;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface UserTotals {
  total: number;
  active: number;
  pending: number;
  archived: number;
}

const EMAIL_TAKEN = 'Já existe um usuário com este e-mail.';

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  allClients: true,
  mfaEnabled: true,
  mfaRequired: true,
  lastLoginAt: true,
  createdAt: true,
  passwordHash: true,
  clients: { select: { client: { select: { id: true, name: true } } } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toInternal(row: UserRow): InternalUser {
  const { clients, passwordHash: _hash, ...rest } = row;
  // Admin vê todos os clientes por definição.
  const allClients = row.role === 'ADMIN' || row.allClients;
  return {
    ...rest,
    allClients,
    clients: allClients
      ? []
      : clients.map((c) => c.client).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

const INTERNAL: Prisma.UserWhereInput = { role: { in: [...INTERNAL_ROLES] } };

/** H05: gestão de usuários internos (admin, gerente, analista). */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly invites: InviteService,
    private readonly audit: AuditService,
  ) {}

  async list(filter: ListUsersInput): Promise<Page<InternalUser> & { totals: UserTotals }> {
    const search = filter.search
      ? {
          OR: [
            { name: { contains: filter.search, mode: 'insensitive' as const } },
            { email: { contains: filter.search.toLowerCase() } },
          ],
        }
      : {};
    const where: Prisma.UserWhereInput = {
      AND: [
        INTERNAL,
        filter.role ? { role: filter.role } : {},
        filter.status ? { status: filter.status } : {},
        search,
      ],
    };
    const [rows, total, byStatus] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.groupBy({
        by: ['status'],
        where: INTERNAL,
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
    ]);
    const count = (status: UserStatus) => {
      const entry = byStatus.find((b) => b.status === status);
      return typeof entry?._count === 'object' ? (entry._count._all ?? 0) : 0;
    };
    const totals: UserTotals = {
      total: byStatus.reduce(
        (sum, b) => sum + (typeof b._count === 'object' ? (b._count._all ?? 0) : 0),
        0,
      ),
      active: count('ACTIVE'),
      pending: count('PENDING'),
      archived: count('ARCHIVED'),
    };
    return {
      items: rows.map(toInternal),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals,
    };
  }

  async get(id: string): Promise<InternalUser> {
    return toInternal(await this.findInternal(id));
  }

  /** `actorId` nulo: criado pelo sistema (comando `run admin:create`). */
  async create(input: CreateUserInput, actorId: string | null, ip?: string): Promise<InternalUser> {
    const email = normalizeEmail(input.email);
    await this.assertEmailFree(email);
    const clientIds = await this.validClientIds(input.role, input.allClients, input.clientIds);
    const created = await this.prisma.user.create({
      data: {
        name: input.name,
        email,
        role: input.role,
        status: 'PENDING',
        allClients: input.role !== 'ADMIN' && input.allClients,
        mfaRequired: input.mfaRequired,
        createdById: actorId,
        clients: { create: clientIds.map((clientId) => ({ clientId })) },
      },
      select: userSelect,
    });
    await this.audit.record({
      actorId,
      actorType: actorId ? 'USER' : 'SYSTEM',
      action: 'user.created',
      entity: 'User',
      entityId: created.id,
      ip,
      summary: {
        role: created.role,
        clients: created.allClients ? 'all' : clientIds.length,
        mfaRequired: input.mfaRequired,
      },
    });
    if (input.sendInvite) await this.invites.send(created, actorId, ip);
    return toInternal(created);
  }

  async update(
    id: string,
    input: UpdateUserInput,
    actorId: string,
    ip?: string,
  ): Promise<InternalUser> {
    const current = await this.findInternal(id);
    const role = input.role ?? current.role;
    const status = input.status ?? current.status;

    if (input.status === 'ACTIVE' && !current.passwordHash) {
      throw new UnprocessableEntityException({
        code: 'USER_NOT_ACTIVATED',
        message: 'Este usuário ainda não ativou a conta. Reenvie o convite.',
        fields: [{ field: 'status', message: 'Aguardando a ativação pelo convite.' }],
      });
    }
    await this.assertNotLastAdmin(current, role, status);

    let email: string | undefined;
    if (input.email !== undefined) {
      email = normalizeEmail(input.email);
      if (email !== current.email) await this.assertEmailFree(email, id);
    }
    const clientsChanged =
      input.allClients !== undefined || input.clientIds !== undefined || input.role !== undefined;
    const allClients = role !== 'ADMIN' && (input.allClients ?? current.allClients);
    const clientIds = clientsChanged
      ? await this.validClientIds(
          role,
          allClients,
          input.clientIds ?? current.clients.map((c) => c.client.id),
        )
      : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (clientIds) {
        await tx.userClient.deleteMany({ where: { userId: id } });
        await tx.userClient.createMany({
          data: clientIds.map((clientId) => ({ userId: id, clientId })),
        });
      }
      return tx.user.update({
        where: { id },
        data: {
          name: input.name,
          email,
          role: input.role,
          status: input.status,
          mfaRequired: input.mfaRequired,
          allClients: clientsChanged ? allClients : undefined,
        },
        select: userSelect,
      });
    });

    const leftActive = current.status === 'ACTIVE' && status !== 'ACTIVE';
    // Saiu do ativo, mudou de perfil ou de clientes: as sessões abertas carregam o acesso antigo.
    if (
      leftActive ||
      role !== current.role ||
      clientsChanged ||
      (email && email !== current.email)
    ) {
      await this.sessions.revokeAllForUser(id);
    }

    await this.audit.record({
      actorId,
      actorType: 'USER',
      action:
        status === 'ARCHIVED' && current.status !== 'ARCHIVED' ? 'user.archived' : 'user.updated',
      entity: 'User',
      entityId: id,
      ip,
      // Só os nomes dos campos alterados (sem dados pessoais).
      summary: { fields: Object.keys(input).sort(), role, status },
    });
    return toInternal(updated);
  }

  /** Clientes ativos para associar (lista do formulário). */
  clientOptions(): Promise<Array<{ id: string; name: string }>> {
    return this.prisma.client.findMany({
      where: { archivedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  private async findInternal(id: string): Promise<UserRow> {
    const user = await this.prisma.user.findFirst({
      where: { id, ...INTERNAL },
      select: userSelect,
    });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return user;
  }

  private async assertEmailFree(email: string, exceptId?: string): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing && existing.id !== exceptId) {
      throw new ConflictException({
        code: 'EMAIL_TAKEN',
        message: EMAIL_TAKEN,
        fields: [{ field: 'email', message: EMAIL_TAKEN }],
      });
    }
  }

  /** H05: o último admin ativo não pode deixar de ser admin nem sair do ativo. */
  private async assertNotLastAdmin(
    current: UserRow,
    role: Role,
    status: UserStatus,
  ): Promise<void> {
    if (current.role !== 'ADMIN' || current.status !== 'ACTIVE') return;
    if (role === 'ADMIN' && status === 'ACTIVE') return;
    const others = await this.prisma.user.count({
      where: { role: 'ADMIN', status: 'ACTIVE', id: { not: current.id } },
    });
    if (others === 0) {
      throw new UnprocessableEntityException({
        code: 'LAST_ADMIN',
        message: 'Este é o único administrador ativo. Cadastre ou ative outro administrador antes.',
      });
    }
  }

  /** Clientes associados: vazio quando "todos" (ou admin); todos precisam existir e não estar arquivados. */
  private async validClientIds(
    role: Role,
    allClients: boolean,
    clientIds: string[],
  ): Promise<string[]> {
    if (role === 'ADMIN' || allClients) return [];
    const unique = [...new Set(clientIds)];
    if (unique.length === 0) return [];
    const found = await this.prisma.client.count({
      where: { id: { in: unique }, archivedAt: null },
    });
    if (found !== unique.length) {
      throw new UnprocessableEntityException({
        code: 'INVALID_CLIENTS',
        message: 'Algum cliente selecionado não existe ou está arquivado.',
        fields: [{ field: 'clientIds', message: 'Revise os clientes selecionados.' }],
      });
    }
    return unique;
  }
}
