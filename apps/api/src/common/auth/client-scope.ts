import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from './auth.types';

/**
 * Quais clientes o usuário enxerga (isolamento, ADR-003).
 * - all: admin, ou gerente/analista marcado como "todos os clientes";
 * - clients: gerente/analista associado a clientes específicos;
 * - requester: só o próprio cliente, e só os próprios registros (aplicado em cada módulo).
 */
export type ClientScope =
  | { kind: 'all' }
  | { kind: 'clients'; clientIds: readonly string[] }
  | { kind: 'requester'; clientId: string | null; userId: string };

export const NOT_FOUND_MESSAGE = 'Registro não encontrado.';

/** Filtro Prisma por cliente. Use em TODA consulta de dados de cliente. */
export function clientWhere<F extends string = 'clientId'>(
  scope: ClientScope,
  field: F = 'clientId' as F,
): Record<F, unknown> | Record<string, never> {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'clients':
      return { [field]: { in: [...scope.clientIds] } } as Record<F, unknown>;
    case 'requester':
      // Sem cliente vinculado não enxerga nada.
      return { [field]: scope.clientId ?? '00000000-0000-0000-0000-000000000000' } as Record<
        F,
        unknown
      >;
  }
}

export function inScope(scope: ClientScope, clientId: string | null | undefined): boolean {
  if (!clientId) return scope.kind === 'all';
  switch (scope.kind) {
    case 'all':
      return true;
    case 'clients':
      return scope.clientIds.includes(clientId);
    case 'requester':
      return scope.clientId === clientId;
  }
}

/** Fora do escopo responde 404: não revela que o registro existe (spec 02). */
export function assertInScope(scope: ClientScope, clientId: string | null | undefined): void {
  if (!inScope(scope, clientId)) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
  }
}

@Injectable()
export class ClientScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async forUser(user: AuthUser): Promise<ClientScope> {
    if (user.apiToken) {
      const ids = user.apiToken.clientIds;
      return ids === 'all' ? { kind: 'all' } : { kind: 'clients', clientIds: ids };
    }
    if (user.role === 'REQUESTER')
      return { kind: 'requester', clientId: user.clientId, userId: user.id };
    if (user.role === 'ADMIN' || user.allClients) return { kind: 'all' };
    const links = await this.prisma.userClient.findMany({
      where: { userId: user.id },
      select: { clientId: true },
    });
    return { kind: 'clients', clientIds: links.map((link) => link.clientId) };
  }
}
