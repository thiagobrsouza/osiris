import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { API_TOKEN_PREFIX } from '../../common/auth/api-token-scope';
import type { AuthUser } from '../../common/auth/auth.types';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { randomToken, sha256 } from '../../common/security/crypto';
import { addDays, todayIso } from '../../common/validation/dates';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateApiTokenInput } from './api-tokens.schemas';

/** Último uso é gravado no máximo uma vez por minuto (evita escrita a cada requisição). */
const LAST_USED_RESOLUTION_MS = 60_000;

const select = {
  id: true,
  name: true,
  prefix: true,
  scopes: true,
  allClients: true,
  expiresAt: true,
  revokedAt: true,
  lastUsedAt: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true } },
  clients: { select: { client: { select: { id: true, name: true } } } },
} satisfies Prisma.ApiTokenSelect;
type Row = Prisma.ApiTokenGetPayload<{ select: typeof select }>;

export type ApiTokenStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export interface ApiTokenView {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  allClients: boolean;
  clients: Array<{ id: string; name: string }>;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  status: ApiTokenStatus;
}

function statusOf(row: { revokedAt: Date | null; expiresAt: Date | null }, now: Date) {
  if (row.revokedAt) return 'REVOKED';
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  return 'ACTIVE';
}

function toView(row: Row, now = new Date()): ApiTokenView {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    allClients: row.allClients,
    clients: row.clients.map((c) => c.client).sort((a, b) => a.name.localeCompare(b.name)),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    status: statusOf(row, now),
  };
}

/** Fim do dia escolhido no horário de Brasília (o token vale o dia inteiro). */
function endOfDay(isoDay: string): Date {
  return new Date(`${addDays(isoDay, 1)}T00:00:00-03:00`);
}

/** H21 / ADR-008: tokens de API com escopos, clientes permitidos e expiração opcional. */
@Injectable()
export class ApiTokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<ApiTokenView[]> {
    const rows = await this.prisma.apiToken.findMany({ select, orderBy: { createdAt: 'desc' } });
    const now = new Date();
    return rows.map((row) => toView(row, now));
  }

  /** Cria o token; o valor só é devolvido aqui, uma única vez. */
  async create(
    user: AuthUser,
    input: CreateApiTokenInput,
    ip?: string,
  ): Promise<{ token: string; apiToken: ApiTokenView }> {
    if (input.expiresOn && input.expiresOn < todayIso()) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: 'Revise os campos destacados.',
        fields: [{ field: 'expiresOn', message: 'Use hoje ou uma data futura.' }],
      });
    }
    const clientIds = input.allClients ? [] : [...new Set(input.clientIds)];
    if (clientIds.length) {
      const found = await this.prisma.client.count({ where: { id: { in: clientIds } } });
      if (found !== clientIds.length) {
        throw new UnprocessableEntityException({
          code: 'VALIDATION',
          message: 'Revise os campos destacados.',
          fields: [{ field: 'clientIds', message: 'Algum cliente escolhido não existe mais.' }],
        });
      }
    }
    const secret = randomToken(32);
    const token = `${API_TOKEN_PREFIX}${secret}`;
    const row = await this.prisma.apiToken.create({
      data: {
        name: input.name,
        prefix: token.slice(0, API_TOKEN_PREFIX.length + 6),
        tokenHash: sha256(token),
        scopes: input.scopes,
        allClients: input.allClients,
        expiresAt: input.expiresOn ? endOfDay(input.expiresOn) : null,
        createdById: user.id,
        clients: { create: clientIds.map((clientId) => ({ clientId })) },
      },
      select,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'api_token.created',
      entity: 'api_token',
      entityId: row.id,
      summary: `Token "${row.name}" criado (${row.scopes.join(', ')}; ${
        row.allClients ? 'todos os clientes' : `${clientIds.length} cliente(s)`
      }${input.expiresOn ? `; expira em ${input.expiresOn}` : ''})`,
      ip,
    });
    return { token, apiToken: toView(row) };
  }

  /** Revogado para de funcionar na próxima requisição. */
  async revoke(user: AuthUser, id: string, ip?: string): Promise<ApiTokenView> {
    const current = await this.prisma.apiToken.findUnique({
      where: { id },
      select: { name: true },
    });
    if (!current) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    await this.prisma.apiToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'api_token.revoked',
      entity: 'api_token',
      entityId: id,
      summary: `Token "${current.name}" revogado`,
      ip,
    });
    return toView(await this.prisma.apiToken.findUniqueOrThrow({ where: { id }, select }));
  }

  /** Valida o valor recebido no cabeçalho; devolve o "usuário" do token ou null (401). */
  async authenticate(raw: string): Promise<AuthUser | null> {
    if (!raw.startsWith(API_TOKEN_PREFIX) || raw.length > 128) return null;
    const row = await this.prisma.apiToken.findUnique({
      where: { tokenHash: sha256(raw) },
      select: {
        id: true,
        name: true,
        scopes: true,
        allClients: true,
        expiresAt: true,
        revokedAt: true,
        clients: { select: { clientId: true } },
      },
    });
    if (!row || statusOf(row, new Date()) !== 'ACTIVE') return null;
    return {
      id: row.id,
      name: `Token de API: ${row.name}`,
      email: null,
      phone: null,
      // Perfil só para a matriz de permissões; o acesso real é limitado pelos escopos do token.
      role: 'ANALYST',
      status: 'ACTIVE',
      clientId: null,
      allClients: row.allClients,
      mfaEnabled: false,
      mfaRequired: false,
      apiToken: {
        id: row.id,
        scopes: row.scopes,
        clientIds: row.allClients ? 'all' : row.clients.map((c) => c.clientId),
      },
    };
  }

  /**
   * H19: registra o uso do token na auditoria. Alterações sempre; leituras no máximo uma vez
   * por minuto por token (junto com o "último uso"), para não encher o log com monitoramento.
   */
  async recordUse(tokenId: string, method: string, path: string, ip?: string): Promise<void> {
    const now = new Date();
    const touched = await this.prisma.apiToken.updateMany({
      where: {
        id: tokenId,
        OR: [
          { lastUsedAt: null },
          { lastUsedAt: { lt: new Date(now.getTime() - LAST_USED_RESOLUTION_MS) } },
        ],
      },
      data: { lastUsedAt: now },
    });
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (touched.count === 0 && !write) return;
    await this.audit.record({
      actorId: tokenId,
      actorType: 'API_TOKEN',
      action: 'api_token.used',
      entity: 'api_token',
      entityId: tokenId,
      summary: `${method} ${path}`,
      ip,
    });
  }
}
