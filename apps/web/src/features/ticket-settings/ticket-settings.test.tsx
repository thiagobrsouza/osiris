import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { TicketSettingsPage } from './ticket-settings-page';
import type { AdminTicketStatus, TicketFlow } from './types';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/tickets',
  useRouter: () => ({ replace: vi.fn() }),
}));

const status = (
  id: string,
  name: string,
  category: AdminTicketStatus['category'],
  extra: Partial<AdminTicketStatus> = {},
): AdminTicketStatus => ({
  id,
  name,
  color: '#0F766E',
  category,
  system: false,
  active: true,
  position: 1,
  ticketCount: 0,
  ...extra,
});
const STATUSES = [
  status('s1', 'Aberto', 'OPEN', { system: true, ticketCount: 4 }),
  status('s2', 'Em atendimento', 'IN_PROGRESS', { ticketCount: 2 }),
  status('s3', 'Aguardando retorno', 'WAITING_REQUESTER'),
  status('s4', 'Resolvido', 'RESOLVED'),
  status('s5', 'Fechado', 'CLOSED'),
  status('s6', 'Encerrado sem resposta', 'CLOSED'),
];
const FLOW: TicketFlow = {
  reopenDays: 7,
  firstTransition: { days: 1, statusId: 's2' },
  noResponse: { days: 2, statusId: 's3' },
  autoClose: { days: 7, statusId: 's6', notifyRequester: true },
};
const asManager =
  (permissions = ['settings:system', 'tickets:manage']) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'MANAGER' }, permissions });

describe('H18: Definições de tickets', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra o resumo do fluxo e salva novos prazos', async () => {
    const fetchMock = mockApi({
      'GET /v1/settings/ticket-statuses': { body: STATUSES },
      'GET /v1/settings/ticket-flow': { body: FLOW },
      'PUT /v1/settings/ticket-flow': (body) => ({ body }),
    });
    renderWithProviders(<TicketSettingsPage />, asManager());
    expect(
      await screen.findByText(
        'Resumo: Aberto → Em atendimento (1d) → Aguardando retorno (2d) → Encerrado sem resposta (7d)',
      ),
    ).toBeInTheDocument();

    const noResponse = screen.getByRole('region', { name: 'Sem retorno do requisitante' });
    const days = within(noResponse).getByLabelText('Dias sem interação');
    await userEvent.clear(days);
    await userEvent.type(days, '3');
    expect(screen.getByText(/Aguardando retorno \(3d\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Avisar o requisitante por e-mail ao encerrar'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar fluxo' }));
    expect(await screen.findByText('Fluxo salvo')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PUT /v1/settings/ticket-flow')).toEqual({
      ...FLOW,
      noResponse: { days: 3, statusId: 's3' },
      autoClose: { days: 7, statusId: 's6', notifyRequester: false },
    });
  });

  it('dias ≤ 0, não inteiros ou encerramento antes da cobrança: erro no campo e nada é salvo', async () => {
    const fetchMock = mockApi({
      'GET /v1/settings/ticket-statuses': { body: STATUSES },
      'GET /v1/settings/ticket-flow': { body: FLOW },
    });
    renderWithProviders(<TicketSettingsPage />, asManager());
    const first = within(
      await screen.findByRole('region', { name: 'Primeira transição automática' }),
    ).getByLabelText('Após quantos dias em "Aberto"');
    await userEvent.clear(first);
    await userEvent.type(first, '0');
    const close = screen.getByLabelText('Dias sem interação até encerrar');
    await userEvent.clear(close);
    await userEvent.type(close, '2');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar fluxo' }));
    expect(await screen.findByText('Use pelo menos 1 dia.')).toBeInTheDocument();
    expect(
      screen.getByText('Use mais dias que a etapa "sem retorno do requisitante".'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/settings/ticket-flow',
      expect.objectContaining({ method: 'PUT' }),
    );
  });

  it('status: cria, desativa e só oferece excluir quando não há chamados; "Aberto" é fixo', async () => {
    const fetchMock = mockApi({
      'GET /v1/settings/ticket-statuses': { body: STATUSES },
      'GET /v1/settings/ticket-flow': { body: FLOW },
      'POST /v1/settings/ticket-statuses': {
        status: 201,
        body: status('s7', 'Em triagem', 'IN_PROGRESS'),
      },
      'PATCH /v1/settings/ticket-statuses/s4': {
        body: status('s4', 'Resolvido', 'RESOLVED', { active: false }),
      },
    });
    renderWithProviders(<TicketSettingsPage />, asManager());
    await screen.findByText('Encerrado sem resposta', { selector: 'td span' });
    expect(
      screen.queryByRole('button', { name: 'Excluir Em atendimento' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir Resolvido' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desativar Aberto' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Desativar Resolvido' }));
    expect(await screen.findByText('Status atualizado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/settings/ticket-statuses/s4')).toEqual({ active: false });

    await userEvent.click(screen.getByRole('button', { name: 'Novo status' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Nome/), 'Em triagem');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Status salvo')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/settings/ticket-statuses')).toEqual({
      name: 'Em triagem',
      color: '#0F766E',
      category: 'IN_PROGRESS',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Editar Aberto' }));
    const edit = await screen.findByRole('dialog');
    expect(within(edit).getByLabelText(/Nome/)).toBeDisabled();
    expect(within(edit).getByLabelText(/Etapa do fluxo/)).toBeDisabled();
  });

  it('sem permissão mostra acesso restrito', () => {
    mockApi({});
    renderWithProviders(<TicketSettingsPage />, asManager(['tickets:manage']));
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
  });
});
