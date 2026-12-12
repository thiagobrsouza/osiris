import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import type { ZodError } from 'zod';
import { type ClientScope, ClientScopeService, inScope } from '../../common/auth/client-scope';
import type { AuthUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { normalizeEmail } from '../auth/auth.service';
import { InviteService } from '../auth/invite.service';
import { createClientSchema } from '../clients/clients.schemas';
import { createRequesterSchema } from '../requesters/requesters.schemas';
import { readTable, type SheetRow, SpreadsheetError } from './spreadsheet';

export type ImportKind = 'clients' | 'requesters';

export interface ImportLineIssue {
  line: number;
  message: string;
}

export interface ImportResult {
  kind: ImportKind;
  total: number;
  created: number;
  errors: ImportLineIssue[];
  /** Linhas cadastradas com ressalva (ex.: convite não enviado). */
  warnings: ImportLineIssue[];
}

/** Colunas aceitas (cabeçalhos normalizados: minúsculas, sem acento, `_` no lugar de espaço). */
export const IMPORT_COLUMNS = {
  clients: {
    columns: {
      name: ['nome', 'razao_social', 'cliente'],
      cnpj: ['cnpj'],
      address: ['logradouro', 'endereco'],
      notes: ['notas', 'observacoes', 'observacao'],
    },
    required: ['name', 'cnpj'],
  },
  requesters: {
    columns: {
      clientCnpj: ['cnpj_do_cliente', 'cnpj_cliente', 'cliente_cnpj', 'cnpj'],
      name: ['nome'],
      email: ['e_mail', 'email'],
      phone: ['telefone', 'celular'],
    },
    required: ['clientCnpj', 'name', 'email'],
  },
} as const;

/** Excel guarda CNPJ como número e perde os zeros à esquerda: completa até 14 dígitos. */
function cnpjFromCell(value: string): string {
  const digits = value.replace(/\D/g, '');
  return /^\d{12,13}$/.test(digits) && /^\d+$/.test(value) ? digits.padStart(14, '0') : value;
}

function firstIssue(error: ZodError): string {
  return error.issues[0]?.message ?? 'Linha inválida.';
}

/**
 * H31 / ADR-022: importação de clientes e requisitantes (tela e `run import`).
 * Linha a linha: as válidas são cadastradas; as inválidas voltam no relatório com o motivo.
 * `actor` nulo = CLI (Sistema, sem restrição de clientes).
 */
@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly audit: AuditService,
    private readonly invites: InviteService,
  ) {}

  async import(
    actor: AuthUser | null,
    kind: ImportKind,
    file: { buffer: Buffer; filename: string },
    ip?: string,
  ): Promise<ImportResult> {
    const spec = IMPORT_COLUMNS[kind];
    let rows: SheetRow[];
    try {
      rows = await readTable(file.buffer, file.filename, spec.columns, spec.required);
    } catch (error) {
      if (error instanceof SpreadsheetError) {
        throw new UnprocessableEntityException({
          code: 'IMPORT_INVALID_FILE',
          message: error.message,
        });
      }
      throw error;
    }
    const scope: ClientScope = actor ? await this.scopes.forUser(actor) : { kind: 'all' };
    const result: ImportResult = { kind, total: rows.length, created: 0, errors: [], warnings: [] };
    if (kind === 'clients') await this.importClients(actor, scope, rows, result, ip);
    else await this.importRequesters(actor, scope, rows, result, ip);

    await this.audit.record({
      actorId: actor?.id ?? null,
      actorType: actor ? 'USER' : 'SYSTEM',
      action: `import.${kind}`,
      entity: kind === 'clients' ? 'Client' : 'User',
      ip,
      summary: { total: result.total, created: result.created, errors: result.errors.length },
    });
    return result;
  }

  private async importClients(
    actor: AuthUser | null,
    scope: ClientScope,
    rows: SheetRow[],
    result: ImportResult,
    ip?: string,
  ): Promise<void> {
    const seen = new Map<string, number>();
    for (const { line, values } of rows) {
      const parsed = createClientSchema.safeParse({
        name: values.name ?? '',
        cnpj: cnpjFromCell(values.cnpj ?? ''),
        address: values.address ?? '',
        notes: values.notes ?? '',
      });
      if (!parsed.success) {
        result.errors.push({ line, message: firstIssue(parsed.error) });
        continue;
      }
      const input = parsed.data;
      const repeated = seen.get(input.cnpj);
      if (repeated) {
        result.errors.push({ line, message: `CNPJ repetido no arquivo (linha ${repeated}).` });
        continue;
      }
      seen.set(input.cnpj, line);
      if (await this.prisma.client.count({ where: { cnpj: input.cnpj } })) {
        result.errors.push({ line, message: 'Já existe um cliente com este CNPJ.' });
        continue;
      }
      const created = await this.prisma.client.create({
        data: {
          ...input,
          // Como no cadastro manual: quem só vê clientes associados passa a ver o que importou.
          analysts:
            actor && scope.kind === 'clients' ? { create: { userId: actor.id } } : undefined,
        },
        select: { id: true },
      });
      await this.audit.record({
        actorId: actor?.id ?? null,
        actorType: actor ? 'USER' : 'SYSTEM',
        action: 'client.created',
        entity: 'Client',
        entityId: created.id,
        ip,
        summary: { source: 'import' },
      });
      result.created++;
    }
  }

  private async importRequesters(
    actor: AuthUser | null,
    scope: ClientScope,
    rows: SheetRow[],
    result: ImportResult,
    ip?: string,
  ): Promise<void> {
    const clients = new Map<string, { id: string; archivedAt: Date | null } | null>();
    const seen = new Map<string, number>();
    for (const { line, values } of rows) {
      const cnpj = cnpjFromCell(values.clientCnpj ?? '').replace(/\D/g, '');
      if (!clients.has(cnpj)) {
        const found = await this.prisma.client.findUnique({
          where: { cnpj },
          select: { id: true, archivedAt: true },
        });
        clients.set(cnpj, found && inScope(scope, found.id) ? found : null);
      }
      const client = clients.get(cnpj);
      if (!client) {
        result.errors.push({ line, message: 'Cliente não encontrado para este CNPJ.' });
        continue;
      }
      if (client.archivedAt) {
        result.errors.push({
          line,
          message: 'Cliente arquivado: desarquive antes de importar requisitantes.',
        });
        continue;
      }
      const parsed = createRequesterSchema.safeParse({
        name: values.name ?? '',
        email: values.email ?? '',
        phone: values.phone ?? '',
      });
      if (!parsed.success) {
        result.errors.push({ line, message: firstIssue(parsed.error) });
        continue;
      }
      const email = normalizeEmail(parsed.data.email);
      const repeated = seen.get(email);
      if (repeated) {
        result.errors.push({ line, message: `E-mail repetido no arquivo (linha ${repeated}).` });
        continue;
      }
      seen.set(email, line);
      if (await this.prisma.user.count({ where: { email } })) {
        result.errors.push({ line, message: 'Já existe um usuário com este e-mail.' });
        continue;
      }
      const created = await this.prisma.user.create({
        data: {
          name: parsed.data.name,
          email,
          phone: parsed.data.phone ?? null,
          role: 'REQUESTER',
          status: 'PENDING',
          clientId: client.id,
          createdById: actor?.id ?? null,
        },
        select: { id: true, name: true, email: true, status: true },
      });
      await this.audit.record({
        actorId: actor?.id ?? null,
        actorType: actor ? 'USER' : 'SYSTEM',
        action: 'requester.created',
        entity: 'User',
        entityId: created.id,
        ip,
        summary: { clientId: client.id, source: 'import' },
      });
      result.created++;
      try {
        await this.invites.send(created, actor?.id ?? null, ip);
      } catch (error) {
        this.logger.warn(
          `Convite não enviado na importação: ${error instanceof Error ? error.message : 'erro'}`,
        );
        result.warnings.push({
          line,
          message: 'Cadastrado, mas o convite não foi enviado. Use "Reenviar".',
        });
      }
    }
  }
}
