import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { detail, STATUSES, ticket } from './fixtures';
import { TicketDetailPage } from './ticket-detail';
import { TicketsQueue } from './tickets-queue';
import { formatDuration } from './types';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/tickets',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const asAnalyst =
  (permissions: string[] = ['tickets:manage', 'tickets:delete']) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions });

const page = (items = [ticket()]) => ({
  body: {
    items,
    page: 1,
    pageSize: 20,
    total: items.length,
    totals: { queue: 6, inProgress: 2, waiting: 1 },
  },
});

describe('H14: fila do analista', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
  });

  it('mostra totais, linhas com protocolo, prioridade, status, responsável e tempo; filtra "atribuídos a mim"', async () => {
    const fetchMock = mockApi({
      'GET /v1/ticket-statuses': { body: STATUSES },
      'GET /v1/tickets?page=1&pageSize=20&sort=lastActivityAt': page(),
      'GET /v1/tickets?page=1&pageSize=20&sort=lastActivityAt&assigned=me': page([]),
    });
    renderWithProviders(<TicketsQueue />, asAnalyst());
    const row = (await screen.findByText('INC-4092')).closest('tr')!;
    expect(within(row).getByText('Lentidão no ERP fiscal')).toBeInTheDocument();
    expect(within(row).getByText('Alta')).toBeInTheDocument();
    expect(within(row).getByText('Em atendimento')).toBeInTheDocument();
    expect(within(row).getByText('Mariana Costa')).toBeInTheDocument();
    expect(within(row).getByText('2 d 4 h 15 min')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();

    await userEvent.click(row);
    expect(push).toHaveBeenCalledWith('/tickets/t1');

    await userEvent.selectOptions(screen.getByLabelText('Responsável'), 'me');
    expect(await screen.findByText('Nenhum chamado encontrado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/tickets?page=1&pageSize=20&sort=lastActivityAt&assigned=me',
      expect.anything(),
    );
  });

  it('abre chamado em nome do requisitante: escolhe cliente, requisitante e prioridade "Crítica"', async () => {
    const fetchMock = mockApi({
      'GET /v1/ticket-statuses': { body: STATUSES },
      'GET /v1/tickets?page=1&pageSize=20&sort=lastActivityAt': page([]),
      'GET /v1/clients?archived=false&pageSize=100': {
        body: {
          items: [{ id: 'c1', name: 'Horizonte' }],
          page: 1,
          pageSize: 100,
          total: 1,
          totals: { active: 1, archived: 0 },
        },
      },
      'GET /v1/clients/c1/requesters?group=current&pageSize=100': {
        body: { items: [{ id: 'r1', name: 'Carlos Souza' }] },
      },
      'GET /v1/tickets/assignee-options?clientId=c1': {
        body: [{ id: 'u1', name: 'Mariana Costa' }],
      },
      'GET /v1/assets?clientId=c1&pageSize=100&sort=name&dir=asc': {
        body: { items: [{ id: 'a1', code: 'AST-0007', name: 'NB-FIN-01' }] },
      },
      'POST /v1/tickets': { status: 201, body: ticket({ id: 't9', protocol: 'INC-9' }) },
    });
    renderWithProviders(<TicketsQueue />, asAnalyst());
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir chamado' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar chamado' }));
    expect(await within(dialog).findByText('Escolha o cliente.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe o assunto.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Assunto/), 'Link caiu');
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Cliente/),
      await within(dialog).findByRole('option', { name: 'Horizonte' }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Requisitante/),
      await within(dialog).findByRole('option', { name: 'Carlos Souza' }),
    );
    await userEvent.selectOptions(within(dialog).getByLabelText('Prioridade'), 'CRITICAL');
    await userEvent.selectOptions(
      within(dialog).getByLabelText('Ativo vinculado'),
      await within(dialog).findByRole('option', { name: 'AST-0007 NB-FIN-01' }),
    );
    await userEvent.type(within(dialog).getByLabelText(/Descrição/), 'Sem internet');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar chamado' }));

    expect(await screen.findByText('Chamado INC-9 aberto')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/tickets')).toEqual({
      clientId: 'c1',
      requesterId: 'r1',
      subject: 'Link caiu',
      description: 'Sem internet',
      priority: 'CRITICAL',
      assigneeId: null,
      assetId: 'a1',
    });
    expect(push).toHaveBeenCalledWith('/tickets/t9');
  });
});

describe('H15–H16: detalhe do analista', () => {
  afterEach(() => vi.unstubAllGlobals());

  const routes = {
    'GET /v1/ticket-statuses': { body: STATUSES },
    'GET /v1/clients?archived=false&pageSize=100': {
      body: {
        items: [{ id: 'c1', name: 'Construtora Horizonte' }],
        page: 1,
        pageSize: 100,
        total: 1,
        totals: { active: 1, archived: 0 },
      },
    },
    'GET /v1/clients/c1/requesters?group=current&pageSize=100': {
      body: { items: [{ id: 'r1', name: 'Carlos Souza' }] },
    },
    'GET /v1/tickets/assignee-options?clientId=c1': {
      body: [
        { id: 'u1', name: 'Mariana Costa' },
        { id: 'u2', name: 'Rafael Lima' },
      ],
    },
  };

  it('mostra descrição, tempo decorrido e histórico com nota interna e mudança de → para', async () => {
    mockApi({ ...routes, 'GET /v1/tickets/t1': { body: detail() } });
    renderWithProviders(<TicketDetailPage id="t1" />, asAnalyst());
    expect(
      await screen.findByRole('heading', { name: 'Lentidão no ERP fiscal' }),
    ).toBeInTheDocument();
    expect(screen.getByText('O fechamento leva 10 minutos por nota.')).toBeInTheDocument();
    expect(screen.getByText('Tempo decorrido')).toBeInTheDocument();
    expect(screen.getByText('Disco do servidor cheio.').closest('li')).toHaveTextContent(
      'Nota interna',
    );
    expect(screen.getByText(/Prioridade: Média → Alta/)).toBeInTheDocument();
  });

  it('salva só o que mudou com a versão; em conflito avisa e recarrega', async () => {
    const fetchMock = mockApi({
      ...routes,
      'GET /v1/tickets/t1': { body: detail() },
      'PATCH /v1/tickets/t1': [
        {
          body: detail({
            version: 4,
            assignee: { id: 'u2', name: 'Rafael Lima' },
            status: STATUSES[2]!,
          }),
        },
        {
          status: 409,
          body: {
            status: 409,
            code: 'VERSION_CONFLICT',
            message: 'Outro usuário alterou este chamado.',
          },
        },
      ],
    });
    renderWithProviders(<TicketDetailPage id="t1" />, asAnalyst());
    await screen.findByRole('heading', { name: 'Lentidão no ERP fiscal' });
    await screen.findByRole('option', { name: 'Rafael Lima' });
    await userEvent.selectOptions(screen.getByLabelText('Analista responsável'), 'u2');
    await userEvent.selectOptions(screen.getByLabelText('Status do chamado'), 's-wait');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Chamado atualizado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/tickets/t1')).toEqual({
      version: 3,
      statusId: 's-wait',
      assigneeId: 'u2',
    });

    await userEvent.selectOptions(screen.getByLabelText('Prioridade'), 'LOW');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText(/Outro analista alterou este chamado/)).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/tickets/t1')).toEqual({ version: 4, priority: 'LOW' });
  });

  it('envia nota interna e resposta pública; exclui com confirmação', async () => {
    const fetchMock = mockApi({
      ...routes,
      'GET /v1/tickets/t1': { body: detail() },
      'POST /v1/tickets/t1/events': { status: 201, body: detail() },
      'DELETE /v1/tickets/t1': { status: 204 },
    });
    renderWithProviders(<TicketDetailPage id="t1" />, asAnalyst());
    await screen.findByRole('heading', { name: 'Lentidão no ERP fiscal' });

    await userEvent.click(screen.getByRole('button', { name: 'Nota interna' }));
    await userEvent.type(
      screen.getByLabelText('Nota interna', { selector: 'textarea' }),
      'Verificar backup',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nota' }));
    expect(await screen.findByText('Nota salva')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/tickets/t1/events')).toEqual({
      type: 'NOTE',
      body: 'Verificar backup',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Resposta ao requisitante' }));
    await userEvent.type(
      screen.getByLabelText('Resposta ao requisitante', { selector: 'textarea' }),
      'Resolvido!',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText('Resposta enviada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/tickets/t1/events')).toEqual({
      type: 'REPLY',
      body: 'Resolvido!',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Excluir chamado' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Chamado excluído')).toBeInTheDocument();
    expect(push).toHaveBeenCalledWith('/tickets');
  });

  it('sem permissão de excluir, o botão não aparece; formata tempo', async () => {
    mockApi({
      ...routes,
      'GET /v1/tickets/t1': { body: detail({ resolution: { seconds: 3600, running: false } }) },
    });
    renderWithProviders(<TicketDetailPage id="t1" />, asAnalyst(['tickets:manage']));
    await screen.findByRole('heading', { name: 'Lentidão no ERP fiscal' });
    expect(screen.getByText('Tempo de resolução')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir chamado' })).not.toBeInTheDocument();
    expect(formatDuration(59)).toBe('menos de 1 min');
  });
});
