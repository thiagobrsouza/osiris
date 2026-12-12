import { describe, expect, it } from 'vitest';
import {
  PORTAL_ITEMS,
  SETTINGS_TABS,
  SIDEBAR_ITEMS,
  initials,
  isActive,
  itemsFor,
} from './navigation';

const keys = (items: { key: string }[]) => items.map((i) => i.key);

describe('navegação por perfil', () => {
  it('internos veem todos os módulos; requisitante nenhum', () => {
    expect(keys(itemsFor(SIDEBAR_ITEMS, 'ANALYST'))).toEqual([
      'dashboard',
      'tickets',
      'assets',
      'licenses',
      'changes',
      'clients',
      'kb',
      'on-call',
    ]);
    expect(itemsFor(SIDEBAR_ITEMS, 'REQUESTER')).toEqual([]);
  });

  it('abas de Configurações seguem a matriz de permissões', () => {
    expect(keys(itemsFor(SETTINGS_TABS, 'ADMIN'))).toEqual([
      'users',
      'email',
      'tickets',
      'security',
      'api-tokens',
      'reports',
      'audit',
      'profile',
    ]);
    expect(keys(itemsFor(SETTINGS_TABS, 'MANAGER'))).toEqual([
      'email',
      'tickets',
      'reports',
      'profile',
    ]);
    expect(keys(itemsFor(SETTINGS_TABS, 'ANALYST'))).toEqual(['reports', 'profile']);
  });

  it('portal só para requisitante', () => {
    expect(itemsFor(PORTAL_ITEMS, 'REQUESTER')).toHaveLength(2);
    expect(itemsFor(PORTAL_ITEMS, 'ADMIN')).toEqual([]);
  });
});

describe('isActive', () => {
  it('raiz só ativa na raiz', () => {
    expect(isActive('/', '/')).toBe(true);
    expect(isActive('/', '/tickets')).toBe(false);
  });

  it('demais itens ativam no próprio caminho e nos filhos, não em prefixos parciais', () => {
    expect(isActive('/tickets', '/tickets')).toBe(true);
    expect(isActive('/tickets', '/tickets/123')).toBe(true);
    expect(isActive('/tickets', '/tickets-old')).toBe(false);
  });
});

describe('initials', () => {
  it.each([
    ['Mariana Costa', 'MC'],
    ['ana', 'A'],
    ['  Beatriz de Souza Lemos ', 'BL'],
    ['', '?'],
  ])('%s → %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
