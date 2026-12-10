import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from './auth.types';
import {
  ClientScopeService,
  assertInScope,
  clientWhere,
  inScope,
  type ClientScope,
} from './client-scope';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

describe('escopo de clientes', () => {
  const all: ClientScope = { kind: 'all' };
  const some: ClientScope = { kind: 'clients', clientIds: [A] };
  const requester: ClientScope = { kind: 'requester', clientId: A, userId: 'u' };
  const orphan: ClientScope = { kind: 'requester', clientId: null, userId: 'u' };

  it('gera o filtro de consulta', () => {
    expect(clientWhere(all)).toEqual({});
    expect(clientWhere(some)).toEqual({ clientId: { in: [A] } });
    expect(clientWhere(some, 'ownerClientId')).toEqual({ ownerClientId: { in: [A] } });
    expect(clientWhere(requester)).toEqual({ clientId: A });
    expect(clientWhere(orphan)).toEqual({ clientId: '00000000-0000-0000-0000-000000000000' });
  });

  it('confere se um cliente está no escopo', () => {
    expect(inScope(all, B)).toBe(true);
    expect(inScope(some, A)).toBe(true);
    expect(inScope(some, B)).toBe(false);
    expect(inScope(requester, B)).toBe(false);
    expect(inScope(requester, A)).toBe(true);
    expect(inScope(all, null)).toBe(true);
    expect(inScope(some, null)).toBe(false);
  });

  it('fora do escopo responde 404 (não revela o registro)', () => {
    expect(() => assertInScope(some, B)).toThrow(NotFoundException);
    expect(() => assertInScope(some, A)).not.toThrow();
  });
});

describe('ClientScopeService', () => {
  const base = { id: 'u1', clientId: null, allClients: false } as AuthUser;
  const prisma = { userClient: { findMany: vi.fn().mockResolvedValue([{ clientId: A }]) } };
  const service = new ClientScopeService(prisma as never);

  it('admin sempre vê todos', async () => {
    expect(await service.forUser({ ...base, role: 'ADMIN' })).toEqual({ kind: 'all' });
  });

  it('analista ou gerente com "todos os clientes"', async () => {
    expect(await service.forUser({ ...base, role: 'MANAGER', allClients: true })).toEqual({
      kind: 'all',
    });
  });

  it('analista associado a clientes específicos', async () => {
    expect(await service.forUser({ ...base, role: 'ANALYST' })).toEqual({
      kind: 'clients',
      clientIds: [A],
    });
  });

  it('requisitante: só o próprio cliente', async () => {
    expect(await service.forUser({ ...base, role: 'REQUESTER', clientId: B })).toEqual({
      kind: 'requester',
      clientId: B,
      userId: 'u1',
    });
  });
});
