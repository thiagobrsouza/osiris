import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { defaultFilters, ReportsPage, type TicketReport } from './reports-page';

vi.mock('next/navigation', () => ({ usePathname: () => '/settings/reports' }));
afterEach(() => vi.unstubAllGlobals());

const analyst = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions: ['reports:read'] });

const report = (over: Partial<TicketReport> = {}): { body: TicketReport } => ({
  body: {
    totals: { total: 5, concluded: 3, avgResolutionSeconds: 4200 },
    groups: [
      {
        key: 'c1',
        label: 'Clínica Vida Plena',
        total: 3,
        concluded: 2,
        avgResolutionSeconds: 5400,
      },
      {
        key: 'c2',
        label: 'Construtora Horizonte',
        total: 2,
        concluded: 1,
        avgResolutionSeconds: null,
      },
    ],
    topRequests: [
      { subject: 'Senha do e-mail', count: 3 },
      { subject: 'VPN', count: 1 },
    ],
    ...over,
  },
});

describe('H30: tela de relatórios', () => {
  it('abre com os últimos 30 dias, mostra indicadores, consolidação e top 10, e gera planilha', async () => {
    const user = userEvent.setup();
    const { from, to } = defaultFilters();
    const base = `view=client&from=${from}&to=${to}`;
    const fetchMock = mockApi({
      'GET /v1/reports/options': {
        body: {
          clients: [{ id: 'c1', name: 'Clínica Vida Plena' }],
          analysts: [{ id: 'a1', name: 'Mariana' }],
        },
      },
      [`GET /v1/reports/tickets?${base}`]: report(),
      [`GET /v1/reports/tickets?view=analyst&from=${from}&to=${to}&clientId=c1`]: report({
        groups: [
          { key: '', label: 'Sem responsável', total: 1, concluded: 0, avgResolutionSeconds: null },
        ],
        topRequests: [],
      }),
    });
    renderWithProviders(<ReportsPage />, analyst);

    expect(await screen.findByText('Clínica Vida Plena', { selector: 'td' })).toBeInTheDocument();
    expect(screen.getByText('Chamados no período').nextSibling).toHaveTextContent('5');
    expect(screen.getByText('Tempo médio (TMA)').nextSibling).toHaveTextContent('1 h 10 min');
    expect(screen.getByRole('link', { name: 'Gerar planilha' })).toHaveAttribute(
      'href',
      `/api/v1/reports/tickets.xlsx?${base}`,
    );
    const top = screen.getByText('Top 10 solicitações').closest('section')!;
    expect(within(top).getByText('Senha do e-mail')).toBeInTheDocument();
    expect(within(top).getByText('3 chamados')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Construtora Horizonte 2 1 —/ })).toBeInTheDocument();

    // Muda a visão e o cliente: só consulta ao executar.
    await user.selectOptions(screen.getByLabelText('Visão do relatório'), 'analyst');
    await user.selectOptions(screen.getByLabelText('Cliente'), 'c1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Executar relatório' }));
    expect(await screen.findByText('Sem responsável')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Analista' })).toBeInTheDocument();
    expect(screen.getByText(/Exibindo consolidação por analista/)).toBeInTheDocument();
  });

  it('impede período invertido e nega quem não tem acesso', async () => {
    const user = userEvent.setup();
    const { from, to } = defaultFilters();
    mockApi({
      'GET /v1/reports/options': { body: { clients: [], analysts: [] } },
      [`GET /v1/reports/tickets?view=client&from=${from}&to=${to}`]: report(),
    });
    const { unmount } = renderWithProviders(<ReportsPage />, analyst);
    const toField = screen.getByLabelText(/Data final/);
    await user.clear(toField);
    await user.type(toField, '2020-01-01');
    expect(
      screen.getByText('A data final deve ser igual ou posterior à inicial.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Executar relatório' })).toBeDisabled();
    unmount();

    renderWithProviders(<ReportsPage />, (c) =>
      c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'REQUESTER' }, permissions: [] }),
    );
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
  });
});
