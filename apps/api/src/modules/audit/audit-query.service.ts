import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { paginationSchema, skipTake, type Page } from '../../common/http/pagination';

/** Retenção dos registros (ADR-011). */
export const AUDIT_RETENTION_DAYS = 7;

export const auditFilterSchema = paginationSchema.extend({
  actorId: z.uuid().optional(),
  action: z.string().trim().max(80).optional(),
  entity: z.string().trim().max(80).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type AuditFilter = z.infer<typeof auditFilterSchema>;

export interface AuditItem {
  id: string;
  createdAt: Date;
  actorId: string | null;
  actorType: string;
  actorName: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  ip: string | null;
  summary: unknown;
}

@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  /** H19: consulta com filtros por usuário, ação, entidade e período (mais recentes primeiro). */
  async list(filter: AuditFilter): Promise<Page<AuditItem>> {
    const where: Prisma.AuditLogWhereInput = {
      actorId: filter.actorId,
      action: filter.action ? { startsWith: filter.action } : undefined,
      entity: filter.entity,
      createdAt: filter.from || filter.to ? { gte: filter.from, lte: filter.to } : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...skipTake(filter.page, filter.pageSize),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((id): id is string => !!id))];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const names = new Map(actors.map((a) => [a.id, a.name]));
    return {
      items: rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        actorId: r.actorId,
        actorType: r.actorType,
        actorName: r.actorId ? (names.get(r.actorId) ?? null) : null,
        action: r.action,
        entity: r.entity,
        entityId: r.entityId,
        ip: r.ip,
        summary: r.summary,
      })),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
    };
  }

  /** H19: apaga registros com mais de 7 dias. Devolve quantos apagou. */
  async purgeExpired(now = new Date()): Promise<number> {
    const limit = new Date(now.getTime() - AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const result = await this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: limit } } });
    return result.count;
  }
}
