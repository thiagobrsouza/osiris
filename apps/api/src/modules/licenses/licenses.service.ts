import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  clientWhere,
  ClientScopeService,
  inScope,
  NOT_FOUND_MESSAGE,
  type ClientScope,
} from '../../common/auth/client-scope';
import { skipTake, type Page } from '../../common/http/pagination';
import { expirySituation, fromIsoDate, todayIso, toIsoDate } from '../../common/validation/dates';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { assetCode } from '../assets/assets.service';
import { AuditService } from '../audit/audit.service';
import type {
  AssignInput,
  CreateLicenseInput,
  ListLicensesInput,
  UpdateLicenseInput,
} from './licenses.schemas';

export type LicenseSituation = 'available' | 'expiring' | 'exhausted' | 'expired' | 'archived';

export interface LicenseView {
  id: string;
  name: string;
  serialKey: string | null;
  quantity: number;
  used: number;
  available: number;
  entryDate: string;
  expiryDate: string | null;
  notes: string | null;
  archivedAt: Date | null;
  situation: LicenseSituation;
  client: { id: string; name: string };
  model: { id: string; name: string; manufacturer: string };
}

export interface LicenseDetail extends LicenseView {
  assets: Array<{ id: string; code: string; name: string }>;
}

export interface LicenseTotals {
  seats: number;
  available: number;
  expiringSoon: number;
  counts: Record<LicenseSituation | 'all', number>;
}

const licenseSelect = {
  id: true,
  name: true,
  serialKey: true,
  quantity: true,
  entryDate: true,
  expiryDate: true,
  notes: true,
  archivedAt: true,
  client: { select: { id: true, name: true } },
  model: { select: { id: true, name: true, manufacturer: { select: { name: true } } } },
  _count: { select: { assets: true } },
} satisfies Prisma.LicenseSelect;
type LicenseRow = Prisma.LicenseGetPayload<{ select: typeof licenseSelect }>;

/** Situação (H24): Vencida > A vencer > Esgotada > Disponível; arquivada à parte. */
export function licenseSituation(
  row: { archivedAt: Date | null; expiryDate: Date | null; quantity: number },
  used: number,
  today: string,
): LicenseSituation {
  if (row.archivedAt) return 'archived';
  const expiry = expirySituation(row.expiryDate, today);
  if (expiry === 'expired') return 'expired';
  if (expiry === 'expiring') return 'expiring';
  return used >= row.quantity ? 'exhausted' : 'available';
}

function toView(row: LicenseRow, today: string): LicenseView {
  const { _count, model, ...rest } = row;
  const used = _count.assets;
  return {
    ...rest,
    used,
    available: Math.max(row.quantity - used, 0),
    entryDate: toIsoDate(row.entryDate),
    expiryDate: row.expiryDate ? toIsoDate(row.expiryDate) : null,
    situation: licenseSituation(row, used, today),
    model: { id: model.id, name: model.name, manufacturer: model.manufacturer.name },
  };
}

const NO_SEATS = 'Sem licenças disponíveis.';
const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });

function fieldError(
  field: string,
  message: string,
  code = 'VALIDATION_ERROR',
): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, fields: [{ field, message }] });
}

/** H24: licenças por cliente, com saldo controlado em transação (bloqueio da linha). */
@Injectable()
export class LicensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(
    user: AuthUser,
    filter: ListLicensesInput,
  ): Promise<Page<LicenseView> & { totals: LicenseTotals }> {
    const scope = await this.scopes.forUser(user);
    const today = todayIso();
    const ids = await this.idsBySituation(scope, today);
    const where: Prisma.LicenseWhereInput = {
      AND: [
        clientWhere(scope) as Prisma.LicenseWhereInput,
        filter.situation ? { id: { in: ids[filter.situation] } } : { archivedAt: null },
        filter.clientId ? { clientId: filter.clientId } : {},
        filter.search
          ? {
              OR: [
                { name: { contains: filter.search, mode: 'insensitive' } },
                { serialKey: { contains: filter.search, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    };
    const order: Prisma.LicenseOrderByWithRelationInput =
      filter.sort === 'expiryDate'
        ? { expiryDate: { sort: filter.dir, nulls: 'last' } }
        : { [filter.sort]: filter.dir };
    const [rows, total, seats] = await Promise.all([
      this.prisma.license.findMany({
        where,
        select: licenseSelect,
        orderBy: [order, { id: 'asc' }],
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.license.count({ where }),
      this.seats(scope),
    ]);
    const count = (key: LicenseSituation) => ids[key].length;
    return {
      items: rows.map((row) => toView(row, today)),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totals: {
        ...seats,
        expiringSoon: count('expiring'),
        counts: {
          available: count('available'),
          expiring: count('expiring'),
          exhausted: count('exhausted'),
          expired: count('expired'),
          archived: count('archived'),
          all: count('available') + count('expiring') + count('exhausted') + count('expired'),
        },
      },
    };
  }

  async get(user: AuthUser, id: string): Promise<LicenseDetail> {
    const row = await this.findInScope(await this.scopes.forUser(user), id);
    const links = await this.prisma.assetLicense.findMany({
      where: { licenseId: id },
      select: { asset: { select: { id: true, number: true, name: true } } },
      orderBy: { asset: { number: 'asc' } },
    });
    return {
      ...toView(row, todayIso()),
      assets: links.map(({ asset }) => ({
        id: asset.id,
        code: assetCode(asset.number),
        name: asset.name,
      })),
    };
  }

  async create(user: AuthUser, input: CreateLicenseInput, ip?: string): Promise<LicenseDetail> {
    const scope = await this.scopes.forUser(user);
    await this.assertClient(scope, input.clientId);
    await this.assertModel(input.modelId);
    const created = await this.prisma.license.create({
      data: {
        ...input,
        entryDate: fromIsoDate(input.entryDate),
        expiryDate: input.expiryDate ? fromIsoDate(input.expiryDate) : null,
      },
      select: { id: true, name: true },
    });
    await this.record(
      user,
      'license.created',
      created.id,
      `Cadastro da licença "${created.name}"`,
      ip,
    );
    return this.get(user, created.id);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateLicenseInput,
    ip?: string,
  ): Promise<LicenseDetail> {
    const scope = await this.scopes.forUser(user);
    const current = await this.findInScope(scope, id);
    if (input.modelId) await this.assertModel(input.modelId);
    const clientId = input.clientId ?? current.client.id;
    if (clientId !== current.client.id) {
      await this.assertClient(scope, clientId);
      if (current._count.assets > 0) {
        throw fieldError(
          'clientId',
          'Desassocie os ativos antes de mudar o cliente da licença.',
          'LICENSE_IN_USE',
        );
      }
    }
    const entry = input.entryDate ?? toIsoDate(current.entryDate);
    const expiry =
      input.expiryDate !== undefined
        ? input.expiryDate
        : current.expiryDate
          ? toIsoDate(current.expiryDate)
          : null;
    if (expiry && expiry < entry) {
      throw fieldError('expiryDate', 'A expiração não pode ser anterior à data de entrada.');
    }
    await this.prisma.$transaction(async (tx) => {
      // Trava a linha: uma associação simultânea não passa entre a conferência e a gravação.
      await tx.$queryRaw`SELECT id FROM licenses WHERE id = ${id}::uuid FOR UPDATE`;
      if (input.quantity !== undefined) {
        const used = await tx.assetLicense.count({ where: { licenseId: id } });
        if (input.quantity < used) {
          throw fieldError(
            'quantity',
            `Há ${used} ativo(s) usando esta licença. Desassocie antes de reduzir abaixo disso.`,
            'QUANTITY_BELOW_USAGE',
          );
        }
      }
      await tx.license.update({
        where: { id },
        data: {
          ...input,
          entryDate: input.entryDate ? fromIsoDate(input.entryDate) : undefined,
          expiryDate:
            input.expiryDate !== undefined
              ? input.expiryDate
                ? fromIsoDate(input.expiryDate)
                : null
              : undefined,
        },
      });
    });
    await this.record(user, 'license.updated', id, `Alteração da licença "${current.name}"`, ip);
    return this.get(user, id);
  }

  async setArchived(
    user: AuthUser,
    id: string,
    archived: boolean,
    ip?: string,
  ): Promise<LicenseDetail> {
    const current = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.license.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
    });
    await this.record(
      user,
      archived ? 'license.archived' : 'license.unarchived',
      id,
      `${archived ? 'Arquivamento' : 'Desarquivamento'} da licença "${current.name}"`,
      ip,
    );
    return this.get(user, id);
  }

  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    const current = await this.findInScope(await this.scopes.forUser(user), id);
    await this.prisma.license.delete({ where: { id } });
    await this.record(user, 'license.deleted', id, `Exclusão da licença "${current.name}"`, ip);
  }

  /**
   * H24: associa cada licença a cada ativo (1 unidade por ativo). Tudo ou nada: com ativo de
   * outro cliente, licença arquivada ou saldo menor que o pedido, nada é gravado.
   * Pares já associados não consomem de novo.
   */
  async assign(user: AuthUser, input: AssignInput, ip?: string): Promise<{ created: number }> {
    const scope = await this.scopes.forUser(user);
    const licenseIds = [...new Set(input.licenseIds)];
    const assetIds = [...new Set(input.assetIds)];
    const created = await this.prisma.$transaction(async (tx) => {
      // Ordem fixa evita deadlock entre pedidos que travam as mesmas licenças.
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          client_id: string;
          quantity: number;
          archived_at: Date | null;
          name: string;
        }>
      >`
        SELECT id, client_id, quantity, archived_at, name FROM licenses
        WHERE id = ANY(${licenseIds}::uuid[]) ORDER BY id FOR UPDATE`;
      const licenses = locked.filter((l) => inScope(scope, l.client_id));
      if (licenses.length !== licenseIds.length) throw notFound();
      const assets = await tx.asset.findMany({
        where: { id: { in: assetIds } },
        select: { id: true, clientId: true, archivedAt: true },
      });
      if (assets.length !== assetIds.length || assets.some((a) => !inScope(scope, a.clientId))) {
        throw notFound();
      }
      if (assets.some((a) => a.archivedAt)) {
        throw new UnprocessableEntityException({
          code: 'ASSET_ARCHIVED',
          message: 'Ativos arquivados não recebem licenças. Desarquive antes.',
        });
      }
      const existing = await tx.assetLicense.findMany({
        where: { licenseId: { in: licenseIds }, assetId: { in: assetIds } },
        select: { licenseId: true, assetId: true },
      });
      const has = new Set(existing.map((e) => `${e.licenseId}:${e.assetId}`));
      const rows: Array<{ licenseId: string; assetId: string }> = [];
      for (const license of licenses) {
        if (license.archived_at) {
          throw new UnprocessableEntityException({
            code: 'LICENSE_ARCHIVED',
            message: `A licença "${license.name}" está arquivada.`,
          });
        }
        if (assets.some((a) => a.clientId !== license.client_id)) {
          throw new UnprocessableEntityException({
            code: 'ASSET_OTHER_CLIENT',
            message: `Só ativos do mesmo cliente da licença "${license.name}" podem ser associados.`,
          });
        }
        const missing = assets.filter((a) => !has.has(`${license.id}:${a.id}`));
        const used = await tx.assetLicense.count({ where: { licenseId: license.id } });
        if (used + missing.length > license.quantity) {
          const left = Math.max(license.quantity - used, 0);
          throw new UnprocessableEntityException({
            code: 'NO_SEATS',
            message: `${NO_SEATS} "${license.name}" tem ${left} de ${license.quantity}; foram pedidos ${missing.length}.`,
          });
        }
        rows.push(...missing.map((a) => ({ licenseId: license.id, assetId: a.id })));
      }
      if (rows.length > 0) await tx.assetLicense.createMany({ data: rows });
      return rows.length;
    });
    if (created > 0) {
      await this.audit.record({
        actorId: user.id,
        action: 'license.assigned',
        entity: 'license',
        entityId: licenseIds.length === 1 ? licenseIds[0] : null,
        summary: `${created} associação(ões) de licença a ativo`,
        ip,
      });
    }
    return { created };
  }

  /** Desassocia: devolve 1 unidade ao saldo. */
  async unassign(
    user: AuthUser,
    licenseId: string,
    assetId: string,
    ip?: string,
  ): Promise<LicenseDetail> {
    await this.findInScope(await this.scopes.forUser(user), licenseId);
    const removed = await this.prisma.assetLicense.deleteMany({ where: { licenseId, assetId } });
    if (removed.count === 0) throw notFound();
    await this.record(
      user,
      'license.unassigned',
      licenseId,
      'Licença desassociada de um ativo',
      ip,
    );
    return this.get(user, licenseId);
  }

  // ---------- apoio ----------

  /** Ids por situação no escopo (a situação depende do uso, por isso vem de uma agregação). */
  private async idsBySituation(
    scope: ClientScope,
    today: string,
  ): Promise<Record<LicenseSituation, string[]>> {
    const scopeSql =
      scope.kind === 'all'
        ? Prisma.empty
        : scope.kind === 'clients' && scope.clientIds.length > 0
          ? Prisma.sql`AND l.client_id = ANY(${[...scope.clientIds]}::uuid[])`
          : Prisma.sql`AND false`;
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        quantity: number;
        expiry_date: Date | null;
        archived_at: Date | null;
        used: number;
      }>
    >`
      SELECT l.id, l.quantity, l.expiry_date, l.archived_at, COUNT(al.asset_id)::int AS used
      FROM licenses l LEFT JOIN asset_licenses al ON al.license_id = l.id
      WHERE true ${scopeSql}
      GROUP BY l.id`;
    const result: Record<LicenseSituation, string[]> = {
      available: [],
      expiring: [],
      exhausted: [],
      expired: [],
      archived: [],
    };
    for (const r of rows) {
      const situation = licenseSituation(
        { archivedAt: r.archived_at, expiryDate: r.expiry_date, quantity: r.quantity },
        r.used,
        today,
      );
      result[situation].push(r.id);
    }
    return result;
  }

  private async seats(scope: ClientScope): Promise<{ seats: number; available: number }> {
    const where: Prisma.LicenseWhereInput = {
      AND: [clientWhere(scope) as Prisma.LicenseWhereInput, { archivedAt: null }],
    };
    const [sum, used] = await Promise.all([
      this.prisma.license.aggregate({ where, _sum: { quantity: true } }),
      this.prisma.assetLicense.count({ where: { license: where } }),
    ]);
    const seats = sum._sum.quantity ?? 0;
    return { seats, available: Math.max(seats - used, 0) };
  }

  private async findInScope(scope: ClientScope, id: string) {
    const row = await this.prisma.license.findFirst({
      where: { AND: [{ id }, clientWhere(scope) as Prisma.LicenseWhereInput] },
      select: licenseSelect,
    });
    if (!row) throw notFound();
    return row;
  }

  private async assertClient(scope: ClientScope, clientId: string): Promise<void> {
    if (!inScope(scope, clientId)) throw fieldError('clientId', 'Cliente não encontrado.');
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { archivedAt: true },
    });
    if (!client) throw fieldError('clientId', 'Cliente não encontrado.');
    if (client.archivedAt) throw fieldError('clientId', 'Este cliente está arquivado.');
  }

  private async assertModel(modelId: string): Promise<void> {
    const model = await this.prisma.assetModel.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) throw fieldError('modelId', 'Modelo não encontrado.');
  }

  private record(user: AuthUser, action: string, entityId: string, summary: string, ip?: string) {
    return this.audit.record({
      actorId: user.id,
      action,
      entity: 'license',
      entityId,
      summary,
      ip,
    });
  }
}
