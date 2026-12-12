import type { Role } from '../../generated/prisma/client';

/**
 * Matriz de permissões (spec 02, ADR-005). Cada ação é verificada pela API com @RequirePermission;
 * o escopo de clientes ("clientes associados") é aplicado à parte pelo ClientScope.
 */
export const PERMISSIONS = {
  'users:manage': ['ADMIN'],
  'requesters:manage': ['ADMIN', 'MANAGER', 'ANALYST'],
  'requesters:delete': ['ADMIN', 'MANAGER'],
  'clients:read': ['ADMIN', 'MANAGER', 'ANALYST'],
  'clients:write': ['ADMIN', 'MANAGER', 'ANALYST'],
  'clients:delete': ['ADMIN', 'MANAGER'],
  'tickets:manage': ['ADMIN', 'MANAGER', 'ANALYST'],
  'tickets:delete': ['ADMIN', 'MANAGER', 'ANALYST'],
  'changes:write': ['ADMIN', 'MANAGER', 'ANALYST'],
  'changes:delete': ['ADMIN', 'MANAGER', 'ANALYST'],
  'inventory:write': ['ADMIN', 'MANAGER', 'ANALYST'],
  'inventory:delete': ['ADMIN', 'MANAGER'],
  'kb:write': ['ADMIN', 'MANAGER', 'ANALYST'],
  'kb:delete': ['ADMIN', 'MANAGER'],
  'settings:system': ['ADMIN', 'MANAGER'],
  'settings:security': ['ADMIN'],
  'apiTokens:manage': ['ADMIN'],
  'reports:read': ['ADMIN', 'MANAGER', 'ANALYST'],
  'oncall:read': ['ADMIN', 'MANAGER', 'ANALYST'],
  'oncall:manage': ['ADMIN', 'MANAGER'],
  'audit:read': ['ADMIN'],
  'privacy:anonymize': ['ADMIN'],
  'portal:use': ['REQUESTER'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Lista de permissões do perfil (enviada ao web em /auth/me para esconder opções). */
export function permissionsFor(role: Role): Permission[] {
  return ALL_PERMISSIONS.filter((permission) => can(role, permission));
}
