import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { InternalHome, type DashboardData } from './internal-home';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const DATA: DashboardData = {
  periodDays: 30,
  tickets: {
    active: 40,
    open: 14,
    periodTotal: 4,
    byStatus: [
      { id: 's1', name: 'Aberto', color: '#0369A1', category: 'OPEN', count: 3 },
      { id: 's2', name: 'Resolvido', color: '#0F766E', category: 'RESOLVED', count: 1 },
    ],
  },
  inventory: { assets: 1284, licensesExpiring: 2 },
  expiringLicenses: [
    {
      id: 'l1',
      name: 'Adobe',
      client: 'Vida Plena',
      quantity: 18,
      used: 12,
      expiryDate: '2027-03-15',
      daysLeft: 5,
    },
    {
      id: 'l2',
      name: 'Microsoft 365',
      client: 'Vida Plena',
      quantity: 120,
      used: 98,
      expiryDate: '2027-03-28',
      daysLeft: 18,
    },
  ],
  recentTickets: [
    {
      id: 't1',
      protocol: 'INC-4092',
      subject: 'VPN caiu',
      client: 'Vida Plena',
      assignee: null,
      updatedAt: '2027-03-10T12:00:00Z',
      status: { name: 'Aberto', color: '#0369A1', category: 'OPEN' },
    },
  ],
};

const seedMe = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, {
    user: { ...sampleUser, role: 'ANALYST' },
    permissions: ['tickets:manage'],
  });

describe('H14/H25: dashboard inicial', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra números, chamados por status, licenças a vencer e recentes', async () => {
    mockApi({ 'GET /v1/dashboard': { body: DATA } });
    renderWithProviders(<InternalHome />, seedMe);
    expect(await screen.findByText('1.284')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('14 abertos sem atendimento')).toBeInTheDocument();
    expect(screen.getByText('2 licenças vencem em até 30 dias')).toBeInTheDocument();
    expect(
      screen.getByText('Os 4 chamados abertos nos últimos 30 dias, pelo status atual'),
    ).toBeInTheDocument();
    const bars = screen.getByRole('list', { name: 'Chamados por status' });
    expect(bars).toHaveTextContent('Aberto3 · 75%');
    expect(bars).toHaveTextContent('Resolvido1 · 25%');
    expect(screen.getByText('5 dias')).toBeInTheDocument();
    expect(screen.getByText('Vida Plena · 98 de 120 em uso')).toBeInTheDocument();
    expect(screen.getByText('INC-4092')).toBeInTheDocument();
    expect(screen.getByText('Sem responsável')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma GMUD programada.')).toBeInTheDocument();
  });

  it('estados vazios', async () => {
    mockApi({
      'GET /v1/dashboard': {
        body: {
          ...DATA,
          tickets: { active: 0, open: 0, periodTotal: 0, byStatus: [] },
          expiringLicenses: [],
          recentTickets: [],
        },
      },
    });
    renderWithProviders(<InternalHome />, seedMe);
    expect(await screen.findByText('Nenhum chamado aberto no período.')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma licença vence nos próximos 30 dias.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum chamado ainda.')).toBeInTheDocument();
  });
});
