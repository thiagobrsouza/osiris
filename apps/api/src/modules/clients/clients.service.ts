import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  clientWhere,
  ClientScopeService,
  NOT_FOUND_MESSAGE,
  type ClientScope,
} from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateClientInput, ListClientsInput, UpdateClientInput } from './clients.schemas';

export interface ClientView {
  id: string;
  name: string;
  cnpj: string;
  address: string | null;
  notes: string | null;
  extraInfo: Array<{ key: string; value: string }>;
  archivedAt: Date | null;
  createdAt: Date;
  requesterCount: number;
}

const CNPJ_TAKEN = 'Já existe um cliente com este CNPJ.';

const clientSelect = {
  id: true,
  name: true,
  cnpj: true,
  address: true,
  notes: true,
  extraInfo: true,
  archivedAt: true,
  createdAt: true,
  _count: { select: { requesters: { where: { status: { not: 'ANONYMIZED' as const } } } } },
} satisfies Prisma.ClientSelect;

type ClientRow = Prisma.ClientGetPayload<{ select: typeof clientSelect }>;

function toView({ _count, extraInfo, ...row }: ClientRow): ClientView {
  return {
    ...row,
    extraInfo: Array.isArray(extraInfo) ? (extraInfo as ClientView['extraInfo']) : [],
    requesterCount: _count.requesters,
  };
}

/**
 * Registros que impedem excluir um cliente (chamados, ativos, licenças...).
 * Cada módulo novo acrescenta sua contagem aqui; com uso, a orientação é arquivar.
 */
export async function clientUsage(prisma: PrismaService, clientId: string): Promise<number> {
  const [tickets, assets, licenses] = await prisma.$transaction([
    prisma.ticket.count({ where: { clientId } }),
    prisma.asset.count({ where: { clientId } }),
    prisma.license.count({ where: { clientId } }),
  ]);
  return tickets + assets + licenses;
}

/** H06: clientes, sempre filtrados pelo escopo do usuário (404 fora dele). */
@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(
    user: AuthUser,
    filter: ListClientsInput,
  ): Promise<Page<ClientView> & { totals: { active: number; archived: number } }> {
    const scope = await this.scopes.forUser(user);
    const digits = filter.search?.replace(/\D/g, '');
    const where: Prisma.ClientWhereInput = {
      AND: [
        clientWhere(scope, 'id') as Prisma.ClientWhereInput,
        { archivedAt: filter.archived ? { not: null } : null },
        filter.search
          ? {
              OR: [
                { name: { contains: filter.search, mode: 'insensitive' } },
                ...(digits ? [{ cnpj: { contains: digits } }] : []),
              ],
            }
          : {},
      ],
    };
    const inScope = clientWhere(scope, 'id') as Prisma.ClientWhereInput;
    const [rows, total, active, archived] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        select: clientSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.client.count({ where }),
      this.prisma.client.count({ where: { AND: [inScope, { archivedAt: null }] } }),
      this.prisma.client.count({ where: { AND: [inScope, { archivedAt: { not: null } }] } }),
    ]);
    return {
      items: rows.map(toView),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: { active, archived },
    };
  }

  async get(user: AuthUser, id: string): Promise<ClientView> {
    return toView(await this.findInScope(await this.scopes.forUser(user), id));
  }

  async create(user: AuthUser, input: CreateClientInput, ip?: string): Promise<ClientView> {
    const scope = await this.scopes.forUser(user);
    await this.assertCnpjFree(input.cnpj);
    const created = await this.prisma.client.create({
      data: {
        ...input,
        // Quem só vê clientes associados passa a ver o cliente que cadastrou.
        analysts: scope.kind === 'clients' ? { create: { userId: user.id } } : undefined,
      },
      select: clientSelect,
    });
    await this.record(user.id, 'client.created', created.id, ip);
    return toView(created);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateClientInput,
    ip?: string,
  ): Promise<ClientView> {
    const current = await this.findInScope(await this.scopes.forUser(user), id);
    if (input.cnpj && input.cnpj !== current.cnpj) await this.assertCnpjFree(input.cnpj);
    const updated = await this.prisma.client.update({
      where: { id },
      data: input,
      select: clientSelect,
    });
    await this.record(user.id, 'client.updated', id, ip, { fields: Object.keys(input).sort() });
    return toView(updated);
  }

  async setArchived(
    user: AuthUser,
    id: string,
    archived: boolean,
    ip?: string,
  ): Promise<ClientView> {
    await this.findInScope(await this.scopes.forUser(user), id);
    const updated = await this.prisma.client.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      select: clientSelect,
    });
    await this.record(user.id, archived ? 'client.archived' : 'client.unarchived', id, ip);
    return toView(updated);
  }

  /** Só gerente/admin. Com chamados, ativos ou licenças: bloqueado (arquivar). Os requisitantes vão junto. */
  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    await this.findInScope(await this.scopes.forUser(user), id);
    if ((await clientUsage(this.prisma, id)) > 0) {
      throw new UnprocessableEntityException({
        code: 'CLIENT_IN_USE',
        message: 'Este cliente tem chamados, ativos ou licenças. Arquive-o em vez de excluir.',
      });
    }
    await this.prisma.$transaction([
      this.prisma.user.deleteMany({ where: { clientId: id, role: 'REQUESTER' } }),
      this.prisma.client.delete({ where: { id } }),
    ]);
    await this.record(user.id, 'client.deleted', id, ip);
  }

  private async findInScope(scope: ClientScope, id: string): Promise<ClientRow> {
    const client = await this.prisma.client.findFirst({
      where: { AND: [{ id }, clientWhere(scope, 'id') as Prisma.ClientWhereInput] },
      select: clientSelect,
    });
    if (!client) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return client;
  }

  private async assertCnpjFree(cnpj: string): Promise<void> {
    const existing = await this.prisma.client.findUnique({ where: { cnpj }, select: { id: true } });
    if (existing) {
      throw new ConflictException({
        code: 'CNPJ_TAKEN',
        message: CNPJ_TAKEN,
        fields: [{ field: 'cnpj', message: CNPJ_TAKEN }],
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
      entity: 'Client',
      entityId,
      ip,
      summary,
    });
  }
}
