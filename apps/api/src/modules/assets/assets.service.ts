import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  assertInScope,
  clientWhere,
  ClientScopeService,
  NOT_FOUND_MESSAGE,
  type ClientScope,
} from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import {
  addDays,
  EXPIRING_WINDOW_DAYS,
  expirySituation,
  fromIsoDate,
  todayIso,
  toIsoDate,
  type ExpirySituation,
} from '../../common/validation/dates';
import type { AssetStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateAssetInput, ListAssetsInput, UpdateAssetInput } from './assets.schemas';

export type AssetSituation = ExpirySituation | 'archived';

export interface AssetView {
  id: string;
  number: number;
  code: string;
  name: string;
  serial: string | null;
  status: AssetStatus;
  entryDate: string;
  expiryDate: string | null;
  notes: string | null;
  archivedAt: Date | null;
  situation: AssetSituation;
  client: { id: string; name: string };
  model: { id: string; name: string; manufacturer: string; type: string };
  owner: { id: string; name: string } | null;
  licenseCount: number;
}

export interface AssetDetail extends AssetView {
  licenses: Array<{
    id: string;
    name: string;
    serialKey: string | null;
    expiryDate: string | null;
  }>;
}

export const assetCode = (n: number) => `AST-${String(n).padStart(4, '0')}`;

const assetSelect = {
  id: true,
  number: true,
  name: true,
  serial: true,
  status: true,
  entryDate: true,
  expiryDate: true,
  notes: true,
  archivedAt: true,
  client: { select: { id: true, name: true } },
  model: {
    select: {
      id: true,
      name: true,
      manufacturer: { select: { name: true } },
      type: { select: { name: true } },
    },
  },
  owner: { select: { id: true, name: true } },
  _count: { select: { licenses: true } },
} satisfies Prisma.AssetSelect;
type AssetRow = Prisma.AssetGetPayload<{ select: typeof assetSelect }>;

function toView(row: AssetRow, today: string): AssetView {
  const { _count, model, ...rest } = row;
  return {
    ...rest,
    code: assetCode(row.number),
    entryDate: toIsoDate(row.entryDate),
    expiryDate: row.expiryDate ? toIsoDate(row.expiryDate) : null,
    situation: row.archivedAt ? 'archived' : expirySituation(row.expiryDate, today),
    model: {
      id: model.id,
      name: model.name,
      manufacturer: model.manufacturer.name,
      type: model.type.name,
    },
    licenseCount: _count.licenses,
  };
}

/** Filtro Prisma da situação (mesma regra de expirySituation). */
export function situationWhere(
  situation: AssetSituation | undefined,
  today: string,
): Prisma.AssetWhereInput & Prisma.LicenseWhereInput {
  const limit = fromIsoDate(addDays(today, EXPIRING_WINDOW_DAYS));
  const now = fromIsoDate(today);
  switch (situation) {
    case 'archived':
      return { archivedAt: { not: null } };
    case 'expired':
      return { archivedAt: null, expiryDate: { lt: now } };
    case 'expiring':
      return { archivedAt: null, expiryDate: { gte: now, lte: limit } };
    case 'valid':
      return { archivedAt: null, OR: [{ expiryDate: null }, { expiryDate: { gt: limit } }] };
    default:
      return { archivedAt: null };
  }
}

const ORDER: Record<
  ListAssetsInput['sort'],
  (dir: 'asc' | 'desc') => Prisma.AssetOrderByWithRelationInput
> = {
  number: (dir) => ({ number: dir }),
  name: (dir) => ({ name: dir }),
  client: (dir) => ({ client: { name: dir } }),
  expiryDate: (dir) => ({ expiryDate: { sort: dir, nulls: 'last' } }),
};

/** H23: ativos dos clientes, sempre no escopo do usuário (404 fora dele). */
@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(
    user: AuthUser,
    filter: ListAssetsInput,
  ): Promise<Page<AssetView> & { totals: Record<AssetSituation | 'active', number> }> {
    const scope = await this.scopes.forUser(user);
    const today = todayIso();
    const inScope = clientWhere(scope) as Prisma.AssetWhereInput;
    const number = /^(?:ast-?)?0*(\d{1,9})$/i.exec(filter.search ?? '')?.[1];
    const where: Prisma.AssetWhereInput = {
      AND: [
        inScope,
        situationWhere(filter.situation, today),
        filter.status ? { status: filter.status } : {},
        filter.clientId ? { clientId: filter.clientId } : {},
        filter.modelId ? { modelId: filter.modelId } : {},
        filter.manufacturerId ? { model: { manufacturerId: filter.manufacturerId } } : {},
        filter.typeId ? { model: { typeId: filter.typeId } } : {},
        filter.search
          ? {
              OR: [
                { name: { contains: filter.search, mode: 'insensitive' } },
                { serial: { contains: filter.search, mode: 'insensitive' } },
                ...(number ? [{ number: Number(number) }] : []),
              ],
            }
          : {},
      ],
    };
    const count = (situation?: AssetSituation) =>
      this.prisma.asset.count({ where: { AND: [inScope, situationWhere(situation, today)] } });
    const [rows, total, active, valid, expiring, expired, archived] = await Promise.all([
      this.prisma.asset.findMany({
        where,
        select: assetSelect,
        orderBy: [ORDER[filter.sort](filter.dir), { id: 'asc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.asset.count({ where }),
      count(),
      count('valid'),
      count('expiring'),
      count('expired'),
      count('archived'),
    ]);
    return {
      items: rows.map((row) => toView(row, today)),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: { active, valid, expiring, expired, archived },
    };
  }

  async get(user: AuthUser, id: string): Promise<AssetDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    const links = await this.prisma.assetLicense.findMany({
      where: { assetId: id },
      select: { license: { select: { id: true, name: true, serialKey: true, expiryDate: true } } },
      orderBy: { license: { name: 'asc' } },
    });
    return {
      ...toView(row, todayIso()),
      licenses: links.map(({ license }) => ({
        ...license,
        expiryDate: license.expiryDate ? toIsoDate(license.expiryDate) : null,
      })),
    };
  }

  async create(user: AuthUser, input: CreateAssetInput, ip?: string): Promise<AssetDetail> {
    const scope = await this.scopes.forUser(user);
    await this.assertClient(scope, input.clientId);
    await this.assertRefs(input.clientId, input.modelId, input.ownerId);
    const created = await this.prisma.asset.create({
      data: {
        ...input,
        ownerId: input.ownerId ?? null,
        entryDate: fromIsoDate(input.entryDate),
        expiryDate: input.expiryDate ? fromIsoDate(input.expiryDate) : null,
      },
      select: { id: true, number: true },
    });
    await this.record(
      user,
      'asset.created',
      created.id,
      `Cadastro do ativo ${assetCode(created.number)}`,
      ip,
    );
    return this.get(user, created.id);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateAssetInput,
    ip?: string,
  ): Promise<AssetDetail> {
    const scope = await this.scopes.forUser(user);
    const current = await this.findInScope(scope, id);
    const clientId = input.clientId ?? current.client.id;
    if (clientId !== current.client.id) {
      await this.assertClient(scope, clientId);
      if (current._count.licenses > 0) {
        throw new UnprocessableEntityException({
          code: 'ASSET_HAS_LICENSES',
          message: 'Desvincule as licenças antes de mudar o cliente do ativo.',
          fields: [
            { field: 'clientId', message: 'Desvincule as licenças antes de mudar o cliente.' },
          ],
        });
      }
    }
    // Responsável precisa ser do cliente: ao trocar o cliente sem informar, o atual sai.
    const ownerId =
      input.ownerId !== undefined
        ? input.ownerId
        : clientId !== current.client.id
          ? null
          : (current.owner?.id ?? null);
    const entry = input.entryDate ?? toIsoDate(current.entryDate);
    const expiry =
      input.expiryDate !== undefined
        ? input.expiryDate
        : current.expiryDate
          ? toIsoDate(current.expiryDate)
          : null;
    if (expiry && expiry < entry) {
      const message = 'A garantia não pode ser anterior à data de entrada.';
      throw new UnprocessableEntityException({
        code: 'VALIDATION_ERROR',
        message,
        fields: [{ field: 'expiryDate', message }],
      });
    }
    await this.assertRefs(clientId, input.modelId, ownerId);
    await this.prisma.asset.update({
      where: { id },
      data: {
        ...input,
        ownerId,
        entryDate: input.entryDate ? fromIsoDate(input.entryDate) : undefined,
        expiryDate:
          input.expiryDate !== undefined
            ? input.expiryDate
              ? fromIsoDate(input.expiryDate)
              : null
            : undefined,
      },
    });
    await this.record(
      user,
      'asset.updated',
      id,
      `Alteração do ativo ${assetCode(current.number)}`,
      ip,
    );
    return this.get(user, id);
  }

  /** Arquivado sai das listas padrão e dos alertas (H23). */
  async setArchived(
    user: AuthUser,
    id: string,
    archived: boolean,
    ip?: string,
  ): Promise<AssetDetail> {
    const current = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.asset.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
    });
    await this.record(
      user,
      archived ? 'asset.archived' : 'asset.unarchived',
      id,
      `${archived ? 'Arquivamento' : 'Desarquivamento'} do ativo ${assetCode(current.number)}`,
      ip,
    );
    return this.get(user, id);
  }

  /** Exclusão (gerente/admin): libera as licenças e desvincula dos chamados. */
  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    const current = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.asset.delete({ where: { id } });
    await this.record(
      user,
      'asset.deleted',
      id,
      `Exclusão do ativo ${assetCode(current.number)}`,
      ip,
    );
  }

  private async findInScope(scope: ClientScope, id: string) {
    const row = await this.prisma.asset.findFirst({
      where: { AND: [{ id }, clientWhere(scope) as Prisma.AssetWhereInput] },
      select: assetSelect,
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }

  private async assertClient(scope: ClientScope, clientId: string): Promise<void> {
    try {
      assertInScope(scope, clientId);
    } catch {
      throw fieldError('clientId', 'Cliente não encontrado.');
    }
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { archivedAt: true },
    });
    if (!client) throw fieldError('clientId', 'Cliente não encontrado.');
    if (client.archivedAt) throw fieldError('clientId', 'Este cliente está arquivado.');
  }

  private async assertRefs(
    clientId: string,
    modelId?: string,
    ownerId?: string | null,
  ): Promise<void> {
    if (
      modelId &&
      !(await this.prisma.assetModel.findUnique({ where: { id: modelId }, select: { id: true } }))
    ) {
      throw fieldError('modelId', 'Modelo não encontrado.');
    }
    if (ownerId) {
      const owner = await this.prisma.user.findFirst({
        where: {
          id: ownerId,
          role: 'REQUESTER',
          clientId,
          status: { notIn: ['ANONYMIZED', 'ARCHIVED'] },
        },
        select: { id: true },
      });
      if (!owner) throw fieldError('ownerId', 'Escolha um requisitante deste cliente.');
    }
  }

  private record(user: AuthUser, action: string, entityId: string, summary: string, ip?: string) {
    return this.audit.record({ actorId: user.id, action, entity: 'asset', entityId, summary, ip });
  }
}

function fieldError(field: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'VALIDATION_ERROR',
    message,
    fields: [{ field, message }],
  });
}
