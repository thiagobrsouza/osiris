import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { AuditPage, formatSummary } from './audit-page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/audit',
  useRouter: () => ({ replace: vi.fn() }),
}));

const seedMe =
  (role: string, permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role }, permissions });

const ITEMS = [
  {
    id: 'a1',
    createdAt: '2026-12-10T13:05:00Z',
    actorId: 't1',
    actorType: 'API_TOKEN',
    actorName: 'Token: Zabbix',
    action: 'api_token.used',
    entity: 'api_token',
    entityId: 't1-0000-0000',
    ip: '10.0.0.5',
    summary: 'GET /api/v1/tickets',
  },
  {
    id: 'a2',
    createdAt: '2026-12-10T12:00:00Z',
    actorId: null,
    actorType: 'SYSTEM',
    actorName: null,
    action: 'audit.purged',
    entity: null,
    entityId: null,
    ip: null,
    summary: { removed: 3 },
  },
];

describe('H19: tela de auditoria', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lista e filtra por quem, ação e período', async () => {
    const from = encodeURIComponent(new Date('2026-12-01T00:00:00').toISOString());
    const to = encodeURIComponent(new Date('2026-12-10T23:59:59.999').toISOString());
    mockApi({
      'GET /v1/audit/options': {
        body: {
          actors: [{ id: 't1', name: 'Token: Zabbix' }],
          actions: ['api_token.used', 'auth.login'],
          entities: ['api_token'],
        },
      },
      'GET /v1/audit?page=1&pageSize=50': {
        body: { items: ITEMS, page: 1, pageSize: 50, total: 2 },
      },
      'GET /v1/audit?page=1&pageSize=50&actorId=t1': {
        body: { items: [ITEMS[0]], page: 1, pageSize: 50, total: 1 },
      },
      'GET /v1/audit?page=1&pageSize=50&actorId=t1&action=auth.login': {
        body: { items: [], page: 1, pageSize: 50, total: 0 },
      },
      [`GET /v1/audit?page=1&pageSize=50&actorId=t1&action=auth.login&from=${from}`]: {
        body: { items: [], page: 1, pageSize: 50, total: 0 },
      },
      [`GET /v1/audit?page=1&pageSize=50&actorId=t1&action=auth.login&from=${from}&to=${to}`]: {
        body: { items: [], page: 1, pageSize: 50, total: 0 },
      },
    });
    renderWithProviders(<AuditPage />, seedMe('ADMIN', ['audit:read']));
    const row = (await screen.findByText('Token: Zabbix', { selector: 'td' })).closest('tr')!;
    expect(within(row).getByText('GET /api/v1/tickets')).toBeInTheDocument();
    expect(screen.getByText('Sistema')).toBeInTheDocument();
    expect(screen.getByText('removed: 3')).toBeInTheDocument();

    await userEvent.selectOptions(await screen.findByLabelText('Quem'), 't1');
    expect(await screen.findByText('api_token.used', { selector: 'code' })).toBeInTheDocument();
    expect(screen.queryByText('Sistema')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'auth.login');
    expect(await screen.findByText('Nenhum registro encontrado')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('De'), '2026-12-01');
    await userEvent.type(screen.getByLabelText('Até'), '2026-11-30');
    expect(
      await screen.findByText('A data final precisa ser igual ou posterior à inicial.'),
    ).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Até'));
    await userEvent.type(screen.getByLabelText('Até'), '2026-12-10');
    expect(
      screen.queryByText('A data final precisa ser igual ou posterior à inicial.'),
    ).not.toBeInTheDocument();
  });

  it('não-admin vê acesso restrito; resumo formatado', () => {
    mockApi({});
    renderWithProviders(<AuditPage />, seedMe('MANAGER', ['settings:system']));
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
    expect(formatSummary({ reason: 'password', attempt: 2 })).toBe('reason: password · attempt: 2');
    expect(formatSummary(null)).toBe('');
  });
});
