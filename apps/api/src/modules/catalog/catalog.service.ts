import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import { clientWhere, ClientScopeService, NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  CatalogItemInput,
  ModelInput,
  UpdateCatalogItemInput,
  UpdateModelInput,
} from './catalog.schemas';

export type CatalogKind = 'type' | 'manufacturer';

export interface CatalogItemView {
  id: string;
  name: string;
  notes: string | null;
  modelCount: number;
}

export interface ModelView {
  id: string;
  name: string;
  notes: string | null;
  manufacturer: { id: string; name: string };
  type: { id: string; name: string };
  assetCount: number;
  licenseCount: number;
}

const LABEL: Record<CatalogKind, { entity: string; taken: string; audit: string }> = {
  type: { entity: 'asset_type', taken: 'Já existe um tipo com este nome.', audit: 'catalog.type' },
  manufacturer: {
    entity: 'manufacturer',
    taken: 'Já existe um fabricante com este nome.',
    audit: 'catalog.manufacturer',
  },
};
const USED_BY_LIMIT = 10;

const modelSelect = {
  id: true,
  name: true,
  notes: true,
  manufacturer: { select: { id: true, name: true } },
  type: { select: { id: true, name: true } },
  _count: { select: { assets: true, licenses: true } },
} satisfies Prisma.AssetModelSelect;
type ModelRow = Prisma.AssetModelGetPayload<{ select: typeof modelSelect }>;

function toModelView({ _count, ...row }: ModelRow): ModelView {
  return { ...row, assetCount: _count.assets, licenseCount: _count.licenses };
}

function inUse(message: string, usedBy: string[], total: number): UnprocessableEntityException {
  const extra = total - usedBy.length;
  return new UnprocessableEntityException({
    code: 'CATALOG_IN_USE',
    message,
    usedBy: extra > 0 ? [...usedBy, `e mais ${extra}`] : usedBy,
  });
}

/**
 * H22: catálogo global (ADR-003) de tipos, fabricantes e modelos.
 * Nomes únicos sem diferenciar maiúsculas (modelo: por fabricante). Exclusão bloqueada se em uso.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
  ) {}

  // ---------- tipos e fabricantes ----------

  async listItems(kind: CatalogKind): Promise<CatalogItemView[]> {
    const args = {
      select: { id: true, name: true, notes: true, _count: { select: { models: true } } },
      orderBy: { name: 'asc' as const },
    };
    const rows =
      kind === 'type'
        ? await this.prisma.assetType.findMany(args)
        : await this.prisma.manufacturer.findMany(args);
    return rows.map(({ _count, ...row }) => ({ ...row, modelCount: _count.models }));
  }

  async createItem(
    user: AuthUser,
    kind: CatalogKind,
    input: CatalogItemInput,
    ip?: string,
  ): Promise<CatalogItemView> {
    await this.assertItemNameFree(kind, input.name);
    const data = { name: input.name, notes: input.notes ?? null };
    const row =
      kind === 'type'
        ? await this.prisma.assetType.create({ data })
        : await this.prisma.manufacturer.create({ data });
    await this.record(
      user,
      `${LABEL[kind].audit}.created`,
      LABEL[kind].entity,
      row.id,
      `Cadastro de "${row.name}"`,
      ip,
    );
    return { id: row.id, name: row.name, notes: row.notes, modelCount: 0 };
  }

  async updateItem(
    user: AuthUser,
    kind: CatalogKind,
    id: string,
    input: UpdateCatalogItemInput,
    ip?: string,
  ): Promise<CatalogItemView> {
    await this.findItem(kind, id);
    if (input.name) await this.assertItemNameFree(kind, input.name, id);
    const args = { where: { id }, data: input };
    if (kind === 'type') await this.prisma.assetType.update(args);
    else await this.prisma.manufacturer.update(args);
    await this.record(
      user,
      `${LABEL[kind].audit}.updated`,
      LABEL[kind].entity,
      id,
      'Cadastro alterado',
      ip,
    );
    return (await this.listItems(kind)).find((item) => item.id === id)!;
  }

  async removeItem(user: AuthUser, kind: CatalogKind, id: string, ip?: string): Promise<void> {
    const item = await this.findItem(kind, id);
    const where = kind === 'type' ? { typeId: id } : { manufacturerId: id };
    const [models, total] = await this.prisma.$transaction([
      this.prisma.assetModel.findMany({
        where,
        select: { name: true, manufacturer: { select: { name: true } } },
        orderBy: { name: 'asc' },
        take: USED_BY_LIMIT,
      }),
      this.prisma.assetModel.count({ where }),
    ]);
    if (total > 0) {
      throw inUse(
        `"${item.name}" é usado por ${total === 1 ? '1 modelo' : `${total} modelos`}. Exclua ou altere os modelos antes.`,
        models.map((m) => `Modelo ${m.manufacturer.name} ${m.name}`),
        total,
      );
    }
    if (kind === 'type') await this.prisma.assetType.delete({ where: { id } });
    else await this.prisma.manufacturer.delete({ where: { id } });
    await this.record(
      user,
      `${LABEL[kind].audit}.deleted`,
      LABEL[kind].entity,
      id,
      `Exclusão de "${item.name}"`,
      ip,
    );
  }

  // ---------- modelos ----------

  async listModels(
    filter: { manufacturerId?: string; typeId?: string } = {},
  ): Promise<ModelView[]> {
    const rows = await this.prisma.assetModel.findMany({
      where: { manufacturerId: filter.manufacturerId, typeId: filter.typeId },
      select: modelSelect,
      orderBy: [{ manufacturer: { name: 'asc' } }, { name: 'asc' }],
    });
    return rows.map(toModelView);
  }

  async createModel(user: AuthUser, input: ModelInput, ip?: string): Promise<ModelView> {
    await this.assertRefs(input.manufacturerId, input.typeId);
    await this.assertModelNameFree(input.manufacturerId, input.name);
    const row = await this.prisma.assetModel.create({
      data: { ...input, notes: input.notes ?? null },
      select: modelSelect,
    });
    await this.record(
      user,
      'catalog.model.created',
      'asset_model',
      row.id,
      `Cadastro de "${row.name}"`,
      ip,
    );
    return toModelView(row);
  }

  async updateModel(
    user: AuthUser,
    id: string,
    input: UpdateModelInput,
    ip?: string,
  ): Promise<ModelView> {
    const current = await this.findModel(id);
    const manufacturerId = input.manufacturerId ?? current.manufacturerId;
    await this.assertRefs(input.manufacturerId, input.typeId);
    if (input.name !== undefined || input.manufacturerId !== undefined) {
      await this.assertModelNameFree(manufacturerId, input.name ?? current.name, id);
    }
    const row = await this.prisma.assetModel.update({
      where: { id },
      data: input,
      select: modelSelect,
    });
    await this.record(user, 'catalog.model.updated', 'asset_model', id, 'Cadastro alterado', ip);
    return toModelView(row);
  }

  /** Lista ativos e licenças que usam o modelo; os de clientes fora do escopo só entram na contagem. */
  async removeModel(user: AuthUser, id: string, ip?: string): Promise<void> {
    const model = await this.findModel(id);
    const scope = await this.scopes.forUser(user);
    const visible = clientWhere(scope);
    const [assets, licenses, assetTotal, licenseTotal] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where: { AND: [{ modelId: id }, visible as Prisma.AssetWhereInput] },
        select: { number: true, name: true },
        orderBy: { number: 'asc' },
        take: USED_BY_LIMIT,
      }),
      this.prisma.license.findMany({
        where: { AND: [{ modelId: id }, visible as Prisma.LicenseWhereInput] },
        select: { name: true },
        orderBy: { name: 'asc' },
        take: USED_BY_LIMIT,
      }),
      this.prisma.asset.count({ where: { modelId: id } }),
      this.prisma.license.count({ where: { modelId: id } }),
    ]);
    const total = assetTotal + licenseTotal;
    if (total > 0) {
      const usedBy = [
        ...assets.map((a) => `Ativo AST-${a.number} ${a.name}`),
        ...licenses.map((l) => `Licença ${l.name}`),
      ].slice(0, USED_BY_LIMIT);
      throw inUse(
        `O modelo "${model.name}" é usado por ${assetTotal} ativo(s) e ${licenseTotal} licença(s). Altere-os antes de excluir.`,
        usedBy,
        total,
      );
    }
    await this.prisma.assetModel.delete({ where: { id } });
    await this.record(
      user,
      'catalog.model.deleted',
      'asset_model',
      id,
      `Exclusão de "${model.name}"`,
      ip,
    );
  }

  // ---------- apoio ----------

  private async findItem(kind: CatalogKind, id: string) {
    const args = { where: { id }, select: { id: true, name: true } };
    const row =
      kind === 'type'
        ? await this.prisma.assetType.findUnique(args)
        : await this.prisma.manufacturer.findUnique(args);
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }

  private async findModel(id: string) {
    const row = await this.prisma.assetModel.findUnique({
      where: { id },
      select: { id: true, name: true, manufacturerId: true },
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }

  private async assertItemNameFree(
    kind: CatalogKind,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const where = {
      name: { equals: name, mode: 'insensitive' as const },
      id: exceptId ? { not: exceptId } : undefined,
    };
    const existing =
      kind === 'type'
        ? await this.prisma.assetType.findFirst({ where, select: { id: true } })
        : await this.prisma.manufacturer.findFirst({ where, select: { id: true } });
    if (existing) {
      throw new ConflictException({
        code: 'NAME_TAKEN',
        message: LABEL[kind].taken,
        fields: [{ field: 'name', message: LABEL[kind].taken }],
      });
    }
  }

  private async assertModelNameFree(
    manufacturerId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.prisma.assetModel.findFirst({
      where: {
        manufacturerId,
        name: { equals: name, mode: 'insensitive' },
        id: exceptId ? { not: exceptId } : undefined,
      },
      select: { id: true },
    });
    if (existing) {
      const message = 'Este fabricante já tem um modelo com este nome.';
      throw new ConflictException({
        code: 'NAME_TAKEN',
        message,
        fields: [{ field: 'name', message }],
      });
    }
  }

  private async assertRefs(manufacturerId?: string, typeId?: string): Promise<void> {
    const fields: Array<{ field: string; message: string }> = [];
    if (
      manufacturerId &&
      !(await this.prisma.manufacturer.findUnique({ where: { id: manufacturerId } }))
    ) {
      fields.push({ field: 'manufacturerId', message: 'Fabricante não encontrado.' });
    }
    if (typeId && !(await this.prisma.assetType.findUnique({ where: { id: typeId } }))) {
      fields.push({ field: 'typeId', message: 'Tipo não encontrado.' });
    }
    if (fields.length > 0) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION_ERROR',
        message: 'Confira os campos.',
        fields,
      });
    }
  }

  private record(
    user: AuthUser,
    action: string,
    entity: string,
    entityId: string,
    summary: string,
    ip?: string,
  ) {
    return this.audit.record({ actorId: user.id, action, entity, entityId, summary, ip });
  }
}
