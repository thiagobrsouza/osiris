import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detail, STATUSES, ticket } from '@/features/tickets/fixtures';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { MyTickets } from './my-tickets';
import { PortalTicketDetail } from './portal-ticket-detail';
import type { PortalTicketDetail as Detail } from './types';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/portal',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const requester = {
  ...sampleUser,
  id: 'r1',
  name: 'Beatriz Lemos',
  role: 'REQUESTER' as const,
  clientId: 'c1',
};
const asRequester = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, { user: requester, permissions: ['portal:use'] });

const waiting = STATUSES[2]!;
const closedStatus = STATUSES[4]!;
const mine = ticket({ status: waiting, requester: { id: 'r1', name: 'Beatriz Lemos' } });
const portalDetail = (overrides: Partial<Detail> = {}): Detail => ({
  ...detail({ status: waiting, requester: { id: 'r1', name: 'Beatriz Lemos' } }),
  events: [
    {
      id: 'e1',
      type: 'REPLY',
      channel: 'WEB',
      body: 'Pode reiniciar o computador?',
      changes: null,
      createdAt: '2026-12-09T14:15:00.000Z',
      author: { id: 'u1', name: 'Mariana Costa', role: 'ANALYST' },
    },
    {
      id: 'e2',
      type: 'REPLY',
      channel: 'EMAIL',
      body: 'Reiniciei.',
      changes: null,
      createdAt: '2026-12-09T14:20:00.000Z',
      author: { id: 'r1', name: 'Beatriz Lemos', role: 'REQUESTER' },
    },
  ],
  reopenUntil: null,
  canReopen: false,
  ...overrides,
});

describe('H09/H10: meus chamados', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
  });

  it('lista os próprios com situação "Aguardando você", totais e filtro', async () => {
    const fetchMock = mockApi({
      'GET /v1/portal/tickets?page=1&pageSize=20': {
        body: {
          items: [mine],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { active: 2, waiting: 1, resolved: 3 },
        },
      },
      'GET /v1/portal/tickets?page=1&pageSize=20&category=RESOLVED': {
        body: {
          items: [],
          page: 1,
          pageSize: 20,
          total: 0,
          totals: { active: 2, waiting: 1, resolved: 3 },
        },
      },
    });
    renderWithProviders(<MyTickets />, asRequester);
    expect(await screen.findByRole('heading', { name: 'Olá, Beatriz Lemos' })).toBeInTheDocument();
    const row = (await screen.findByText('INC-4092')).closest('tr')!;
    expect(within(row).getByText('Aguardando você')).toBeInTheDocument();
    expect(within(row).getByText('Analista: Mariana Costa')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acompanhar INC-4092' })).toHaveAttribute(
      'href',
      '/portal/tickets/t1',
    );

    await userEvent.selectOptions(screen.getByLabelText('Situação'), 'RESOLVED');
    expect(await screen.findByText('Nenhum chamado com estes filtros')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/portal/tickets?page=1&pageSize=20&category=RESOLVED',
      expect.anything(),
    );
  });

  it('H09: abre chamado com urgência (sem "Crítica") e valida campos', async () => {
    const fetchMock = mockApi({
      'GET /v1/portal/tickets?page=1&pageSize=20': {
        body: {
          items: [],
          page: 1,
          pageSize: 20,
          total: 0,
          totals: { active: 0, waiting: 0, resolved: 0 },
        },
      },
      'POST /v1/portal/tickets': { status: 201, body: ticket({ id: 't7', protocol: 'INC-7' }) },
    });
    renderWithProviders(<MyTickets />, asRequester);
    expect(await screen.findByText('Você ainda não abriu chamados')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('option', { name: /Crítica/ })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar chamado' }));
    expect(await within(dialog).findByText('Informe o assunto.')).toBeInTheDocument();
    expect(within(dialog).getByText('Descreva o problema.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Assunto/), 'Outlook não abre');
    await userEvent.selectOptions(within(dialog).getByLabelText('Urgência'), 'HIGH');
    await userEvent.type(within(dialog).getByLabelText(/Detalhes/), 'Desde hoje cedo.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar chamado' }));
    expect(await screen.findByText(/Chamado INC-7 aberto/)).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/portal/tickets')).toEqual({
      subject: 'Outlook não abre',
      priority: 'HIGH',
      description: 'Desde hoje cedo.',
    });
    expect(push).toHaveBeenCalledWith('/portal/tickets/t7');
  });
});

describe('H10–H12: detalhe do requisitante', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra a conversa (as próprias como "Você") e responde', async () => {
    const fetchMock = mockApi({
      'GET /v1/portal/tickets/t1': { body: portalDetail() },
      'POST /v1/portal/tickets/t1/replies': {
        status: 201,
        body: portalDetail({ status: STATUSES[1]! }),
      },
    });
    renderWithProviders(<PortalTicketDetail id="t1" />, asRequester);
    expect(await screen.findByText('Pode reiniciar o computador?')).toBeInTheDocument();
    expect(screen.getByText('Reiniciei.').closest('li')).toHaveTextContent('Você');
    expect(screen.getByText('Reiniciei.').closest('li')).toHaveTextContent('e-mail');
    expect(screen.queryByText('Nota interna')).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Enviar mensagem para o analista'), 'Ainda lento.');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText('Resposta enviada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/portal/tickets/t1/replies')).toEqual({
      body: 'Ainda lento.',
    });
    expect(await screen.findByText('Em atendimento')).toBeInTheDocument();
  });

  it('H12: fecha com confirmação; fechado esconde a resposta e permite reabrir com motivo', async () => {
    const closed = portalDetail({
      status: closedStatus,
      canReopen: true,
      reopenUntil: '2026-12-16T14:00:00.000Z',
      resolution: { seconds: 3600, running: false },
    });
    const fetchMock = mockApi({
      'GET /v1/portal/tickets/t1': { body: portalDetail() },
      'POST /v1/portal/tickets/t1/close': { body: closed },
      'POST /v1/portal/tickets/t1/reopen': { body: portalDetail({ status: STATUSES[0]! }) },
    });
    renderWithProviders(<PortalTicketDetail id="t1" />, asRequester);
    await userEvent.click(await screen.findByRole('button', { name: 'Fechar chamado' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Fechar chamado',
      }),
    );
    expect(await screen.findByText('Chamado fechado')).toBeInTheDocument();
    expect(screen.queryByLabelText('Enviar mensagem para o analista')).not.toBeInTheDocument();
    expect(screen.getByText('Tempo de resolução')).toBeInTheDocument();
    expect(screen.getByText(/Você pode reabrir até 16\/12\/2026/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reabrir chamado' }));
    expect(await screen.findByText('Informe o motivo da reabertura.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Motivo da reabertura/), 'Voltou a travar');
    await userEvent.click(screen.getByRole('button', { name: 'Reabrir chamado' }));
    expect(await screen.findByText('Chamado reaberto')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/portal/tickets/t1/reopen')).toEqual({
      reason: 'Voltou a travar',
    });
  });

  it('H12: fechado há mais de 7 dias orienta abrir novo chamado', async () => {
    mockApi({
      'GET /v1/portal/tickets/t1': {
        body: portalDetail({ status: closedStatus, canReopen: false }),
      },
    });
    renderWithProviders(<PortalTicketDetail id="t1" />, asRequester);
    expect(await screen.findByText(/fechado há mais de 7 dias/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reabrir chamado' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Abrir novo chamado');
  });
});
