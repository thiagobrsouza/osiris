import { Injectable } from '@nestjs/common';
import type { ActorType, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditEntry {
  actorId?: string | null;
  actorType?: ActorType;
  action: string;
  entity?: string;
  entityId?: string | null;
  ip?: string | null;
  /** Resumo sem senhas, tokens ou dados pessoais (ADR-011). */
  summary?: Prisma.InputJsonValue;
}

/** Registro de atividades (H19). Retenção e consulta: T019. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorType: entry.actorType ?? (entry.actorId ? 'USER' : 'SYSTEM'),
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        ip: entry.ip ?? null,
        summary: entry.summary,
      },
    });
  }
}
