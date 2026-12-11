import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ChangeApprovalByLink, PendingApprovals } from './change-approval';
import { ChangeDetail } from './change-detail';
import { ChangesPageView } from './changes-page';
import type { ChangeDetail as Detail, ChangesPage } from './types';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/changes',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const BASE: Detail = {
  id: 'c1',
  code: 'GMUD-214',
  title: 'Migração de regras no firewall',
  client: { id: 'k1', name: 'Vida Plena' },
  owner: { id: 'u1', name: 'Marina Costa' },
  approver: { id: 'r1', name: 'Felipe Duarte' },
  risk: 'HIGH',
  status: 'AWAITING_APPROVAL',
  approvalRequired: true,
  startsAt: '2027-01-09T22:00:00-03:00',
  endsAt: '2027-01-09T23:30:00-03:00',
  approvedAt: null,
  createdAt: '2027-01-01T12:00:00Z',
  updatedAt: '2027-01-01T12:00:00Z',
  ticketCount: 0,
  description: 'Aplicar regras. Retorno: restaurar backup.',
  tickets: [],
  events: [
    {
      id: 'e1',
      action: 'created',
      body: null,
      author: 'Marina Costa',
      createdAt: '2027-01-01T12:00:00Z',
    },
    {
      id: 'e2',
      action: 'approval_requested',
      body: 'Felipe Duarte',
      author: 'Marina Costa',
      createdAt: '2027-01-01T12:00:00Z',
    },
  ],
  can: { edit: true, requestApproval: false, registerApproval: true, execute: false, cancel: true },
};

const PAGE: ChangesPage = {
  items: [BASE],
  page: 1,
  pageSize: 20,
  total: 1,
  totals: { scheduled: 4, awaitingApproval: 1, ready: 2, highRisk: 2 },
};

const asAnalyst = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, {
    user: sampleUser,
    permissions: ['changes:write', 'changes:delete'],
  });

describe('H27: telas de GMUD', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
  });

  it('lista com totais e filtros; registra GMUD com janela e aprovador', async () => {
    const fetchMock = mockApi({
      'GET /v1/changes?page=1&pageSize=20': { body: PAGE },
      'GET /v1/changes?page=1&pageSize=20&risk=CRITICAL': {
        body: { ...PAGE, items: [], total: 0 },
      },
      'GET /v1/clients?archived=false&pageSize=100': {
        body: { items: [{ id: 'k1', name: 'Vida Plena' }] },
      },
      'GET /v1/tickets/assignee-options?clientId=k1': {
        body: [{ id: 'u1', name: 'Mariana Costa' }],
      },
      'GET /v1/clients/k1/requesters?group=current&pageSize=100': {
        body: { items: [{ id: 'r1', name: 'Felipe Duarte' }] },
      },
      'POST /v1/changes': { status: 201, body: { ...BASE, id: 'c9', code: 'GMUD-215' } },
    });
    renderWithProviders(<ChangesPageView />, asAnalyst);
    const row = (await screen.findByRole('link', { name: 'Abrir GMUD-214' })).closest('tr')!;
    const kpis = screen.getByRole('region', { name: 'GMUDs' });
    expect(kpis).toHaveTextContent('Programadas4');
    expect(kpis).toHaveTextContent('Risco alto / crítico2');
    expect(row).toHaveTextContent('Migração de regras no firewall');
    expect(row).toHaveTextContent('Felipe Duarte');
    expect(row).toHaveTextContent('Aguardando aprovação');

    await userEvent.selectOptions(screen.getByLabelText('Risco'), 'CRITICAL');
    expect(await screen.findByText('Nenhuma GMUD encontrada')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Nova GMUD' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar GMUD' }));
    expect(await within(dialog).findByText('Informe o título da mudança.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Título da mudança/), 'Atualização ERP');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Cliente/), 'k1');
    await within(dialog).findByRole('option', { name: 'Felipe Duarte' });
    await userEvent.type(within(dialog).getByLabelText(/Início da execução/), '2027-01-14T23:30');
    await userEvent.type(within(dialog).getByLabelText(/Fim da execução/), '2027-01-14T22:00');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Solicitar aprovação/), 'r1');
    await userEvent.type(
      within(dialog).getByLabelText(/Descrição da mudança/),
      'Aplicar pacote 4.8. Retorno: snapshot.',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar GMUD' }));
    expect(
      await within(dialog).findByText('O fim precisa ser depois do início.'),
    ).toBeInTheDocument();

    const end = within(dialog).getByLabelText(/Fim da execução/);
    await userEvent.clear(end);
    await userEvent.type(end, '2027-01-15T01:00');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar GMUD' }));
    expect(await screen.findByText('GMUD-215 registrada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/changes')).toEqual({
      title: 'Atualização ERP',
      clientId: 'k1',
      ownerId: 'u1',
      startsAt: new Date('2027-01-14T23:30').toISOString(),
      endsAt: new Date('2027-01-15T01:00').toISOString(),
      risk: 'MEDIUM',
      approverId: 'r1',
      description: 'Aplicar pacote 4.8. Retorno: snapshot.',
    });
    expect(push).toHaveBeenCalledWith('/changes/c9');
  });

  it('detalhe: registra aprovação, executa, relaciona chamados e mostra o histórico', async () => {
    const approved: Detail = {
      ...BASE,
      status: 'APPROVED',
      approvedAt: '2027-01-02T12:00:00Z',
      events: [
        ...BASE.events,
        {
          id: 'e3',
          action: 'approved',
          body: 'Aprovação de Felipe Duarte registrada por Mariana Costa: por telefone',
          author: 'Mariana Costa',
          createdAt: '2027-01-02T12:00:00Z',
        },
      ],
      can: {
        edit: false,
        requestApproval: false,
        registerApproval: false,
        execute: true,
        cancel: true,
      },
    };
    const fetchMock = mockApi({
      'GET /v1/changes/c1': { body: BASE },
      'POST /v1/changes/c1/approve': { body: approved },
      'POST /v1/changes/c1/execute': {
        body: {
          ...approved,
          status: 'EXECUTED',
          can: { ...approved.can, execute: false, cancel: false },
        },
      },
      'GET /v1/tickets?clientId=k1&pageSize=100': {
        body: { items: [{ id: 't1', protocol: 'INC-77', subject: 'VPN caiu' }] },
      },
      'POST /v1/changes/c1/tickets': {
        body: {
          ...BASE,
          tickets: [
            {
              id: 't1',
              protocol: 'INC-77',
              subject: 'VPN caiu',
              status: { name: 'Aberto', category: 'OPEN' },
            },
          ],
        },
      },
    });
    renderWithProviders(<ChangeDetail id="c1" />, asAnalyst);
    expect(
      await screen.findByRole('heading', { name: 'Migração de regras no firewall' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Aguardando Felipe Duarte')).toBeInTheDocument();
    expect(screen.getByText('09/01/2027, 22:00 às 23:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como executada' })).not.toBeInTheDocument();
    expect(screen.getByText('Pediu aprovação a: Felipe Duarte')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Relacionar chamados' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'INC-77 VPN caiu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Relacionar 1 chamado' }));
    expect(await screen.findByRole('link', { name: 'INC-77' })).toHaveAttribute(
      'href',
      '/tickets/t1',
    );
    expect(lastBody(fetchMock, 'POST /v1/changes/c1/tickets')).toEqual({ ticketIds: ['t1'] });

    await userEvent.click(screen.getByRole('button', { name: 'Registrar aprovação' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Observação/), 'por telefone');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar aprovação' }));
    expect(await screen.findByText('Aprovação registrada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/changes/c1/approve')).toEqual({ note: 'por telefone' });
    expect(screen.getByText('Aprovada por Felipe Duarte')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Marcar como executada' }));
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Marcar como executada' }));
    expect(await screen.findByText('GMUD marcada como executada')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar GMUD' })).not.toBeInTheDocument();
  });

  it('portal: recusa exige motivo e envia a decisão', async () => {
    const fetchMock = mockApi({
      'GET /v1/portal/changes': [{ body: [BASE] }, { body: [] }],
      'POST /v1/portal/changes/c1/decision': { status: 204 },
    });
    renderWithProviders(<PendingApprovals />);
    const card = await screen.findByRole('article', {
      name: 'GMUD-214 Migração de regras no firewall',
    });
    expect(card).toHaveTextContent('Marina Costa pede sua aprovação · Vida Plena');
    await userEvent.click(within(card).getByRole('button', { name: 'Recusar' }));
    await userEvent.click(within(card).getByRole('button', { name: 'Enviar recusa' }));
    expect(await within(card).findByText('Informe o motivo da recusa.')).toBeInTheDocument();
    await userEvent.type(within(card).getByLabelText(/Motivo da recusa/), 'Fechamento do mês');
    await userEvent.click(within(card).getByRole('button', { name: 'Enviar recusa' }));
    expect(await screen.findByText('Recusa enviada à equipe de TI')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/portal/changes/c1/decision')).toEqual({
      decision: 'reject',
      reason: 'Fechamento do mês',
    });
  });

  it('link do e-mail: aprova sem login; link inválido mostra o aviso', async () => {
    const fetchMock = mockApi({
      'POST /v1/change-approval/check': (body) =>
        (body as { token: string }).token === 'bom-token-com-tamanho-suficiente'
          ? { body: BASE }
          : {
              status: 422,
              body: {
                code: 'APPROVAL_LINK_INVALID',
                message: 'Este link de aprovação não vale mais.',
              },
            },
      'POST /v1/change-approval/decision': { status: 204 },
    });
    const { unmount } = renderWithProviders(
      <ChangeApprovalByLink token="bom-token-com-tamanho-suficiente" />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByText('Obrigado! Sua aprovação foi registrada.')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/change-approval/decision')).toEqual({
      token: 'bom-token-com-tamanho-suficiente',
      decision: 'approve',
    });
    unmount();

    renderWithProviders(<ChangeApprovalByLink token="token-que-ja-foi-usado-antes" />);
    expect(await screen.findByText('Link sem validade')).toBeInTheDocument();
    expect(screen.getByText('Este link de aprovação não vale mais.')).toBeInTheDocument();
  });
});
