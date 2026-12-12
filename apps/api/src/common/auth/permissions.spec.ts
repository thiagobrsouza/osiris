import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { Role } from '../../generated/prisma/client';
import type { AuthContext } from './auth.types';
import { PermissionGuard, REQUIRED_PERMISSIONS } from './permission.guard';
import { ALL_PERMISSIONS, can, permissionsFor, type Permission } from './permissions';

const ROLES: Role[] = ['ADMIN', 'MANAGER', 'ANALYST', 'REQUESTER'];

/** Matriz esperada, escrita a partir da tabela da spec 02 (A, G, An, R). */
const EXPECTED: Record<Permission, [boolean, boolean, boolean, boolean]> = {
  'users:manage': [true, false, false, false],
  'requesters:manage': [true, true, true, false],
  'requesters:delete': [true, true, false, false],
  'clients:read': [true, true, true, false],
  'clients:write': [true, true, true, false],
  'clients:delete': [true, true, false, false],
  'tickets:manage': [true, true, true, false],
  'tickets:delete': [true, true, true, false],
  'changes:write': [true, true, true, false],
  'changes:delete': [true, true, true, false],
  'inventory:write': [true, true, true, false],
  'inventory:delete': [true, true, false, false],
  'kb:write': [true, true, true, false],
  'kb:delete': [true, true, false, false],
  'settings:system': [true, true, false, false],
  'settings:security': [true, false, false, false],
  'apiTokens:manage': [true, false, false, false],
  'reports:read': [true, true, true, false],
  'oncall:read': [true, true, true, false],
  'oncall:manage': [true, true, false, false],
  'audit:read': [true, false, false, false],
  'privacy:anonymize': [true, false, false, false],
  'portal:use': [false, false, false, true],
};

describe('H05: matriz de permissões completa', () => {
  it('toda permissão da API está na matriz esperada', () => {
    expect([...ALL_PERMISSIONS].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  const cases = ALL_PERMISSIONS.flatMap((permission) =>
    ROLES.map((role, index) => [permission, role, EXPECTED[permission][index]] as const),
  );
  it.each(cases)('%s para %s = %s', (permission, role, allowed) => {
    expect(can(role, permission)).toBe(allowed);
  });

  it('lista as permissões de cada perfil', () => {
    expect(permissionsFor('REQUESTER')).toEqual(['portal:use']);
    expect(permissionsFor('ADMIN')).not.toContain('portal:use');
    expect(permissionsFor('MANAGER')).toContain('settings:system');
    expect(permissionsFor('MANAGER')).not.toContain('audit:read');
  });
});

describe('PermissionGuard', () => {
  function context(role: Role | null, required?: Permission[]) {
    const reflector = new Reflector();
    const handler = () => undefined;
    if (required) Reflect.defineMetadata(REQUIRED_PERMISSIONS, required, handler);
    const auth = role ? ({ user: { role } } as AuthContext) : undefined;
    const ctx = {
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ auth }) }),
    } as unknown as ExecutionContext;
    return { guard: new PermissionGuard(reflector), ctx };
  }

  it('libera rota sem exigência', () => {
    const { guard, ctx } = context('REQUESTER');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('libera quando o perfil tem todas as permissões', () => {
    const { guard, ctx } = context('MANAGER', ['clients:write', 'clients:delete']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('H05: gerente e analista recebem 403 na gestão de usuários internos', () => {
    for (const role of ['MANAGER', 'ANALYST'] as const) {
      const { guard, ctx } = context(role, ['users:manage']);
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });

  it('sem usuário autenticado também é 403', () => {
    const { guard, ctx } = context(null, ['clients:read']);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
