import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ClientsPage } from './clients-page';
import { formatCnpj, maskCnpj, type ClientView, type RequesterView } from './types';

vi.mock('next/navigation', () => ({ usePathname: () => '/clients' }));

const asRole =
  (permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions });
const ANALYST = asRole(['clients:read', 'clients:write', 'requesters:manage']);
const MANAGER = asRole([
  'clients:read',
  'clients:write',
  'clients:delete',
  'requesters:manage',
  'requesters:delete',
]);

const vida: ClientView = {
  id: 'c1',
  name: 'Clínica Vida Plena',
  cnpj: '11222333000181',
  address: 'Rua das Flores, 100',
  notes: null,
  extraInfo: [{ key: 'Contrato', value: 'Mensal' }],
  archivedAt: null,
  createdAt: '2026-12-01T00:00:00Z',
  requesterCount: 2,
};
const horizonte: ClientView = {
  ...vida,
  id: 'c2',
  name: 'Construtora Horizonte',
  cnpj: '22333444000102',
  extraInfo: [],
  requesterCount: 0,
};

function req(over: Partial<RequesterView>): RequesterView {
  return {
    id: 'r1',
    clientId: 'c1',
    name: 'Beatriz Lima',
    email: 'beatriz@vida.test',
    phone: '(11) 3333-4444',
    status: 'ACTIVE',
    lastLoginAt: null,
    createdAt: '',
    ...over,
  };
}

const list = (items: ClientView[]) => ({
  body: { items, page: 1, pageSize: 20, total: items.length, totals: { active: 2, archived: 1 } },
});
const reqs = (items: RequesterView[]) => ({
  body: { items, page: 1, pageSize: 20, total: items.length, totals: { current: 2, inactive: 1 } },
});

const ACTIVE_LIST = 'GET /v1/clients?page=1&pageSize=20&archived=false';
const VIDA_REQS = 'GET /v1/clients/c1/requesters?group=current&page=1&pageSize=20';

describe('H06/H07: tela de clientes e requisitantes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('formata e mascara o CNPJ', () => {
    expect(formatCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(maskCnpj('112223330001815555')).toBe('11.222.333/0001-81');
    expect(maskCnpj('11222')).toBe('11.222');
  });

  it('lista a carteira, mostra o primeiro cliente com dados, informações adicionais e requisitantes', async () => {
    mockApi({
      [ACTIVE_LIST]: list([vida, horizonte]),
      [VIDA_REQS]: reqs([req({}), req({ id: 'r2', name: 'Paulo', status: 'PENDING' })]),
      'GET /v1/clients/c2/requesters?group=current&page=1&pageSize=20': reqs([]),
    });
    renderWithProviders(<ClientsPage />, ANALYST);
    expect(await screen.findByRole('heading', { name: 'Clínica Vida Plena' })).toBeInTheDocument();
    expect(screen.getByText('Mensal')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Arquivados\s*\(1\)/ })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Requisitantes de Clínica Vida Plena' });
    expect(within(table).getByText('Pendente')).toBeInTheDocument();
    expect(
      within(table).getByRole('button', { name: 'Reenviar convite: Paulo' }),
    ).toBeInTheDocument();
    // Analista não vê excluir.
    expect(screen.queryByRole('button', { name: 'Excluir cliente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Excluir Beatriz/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Construtora Horizonte/ }));
    expect(
      await screen.findByRole('heading', { name: 'Construtora Horizonte' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Nenhum requisitante aqui')).toBeInTheDocument();
  });

  it('H06: cadastra cliente com máscara de CNPJ e informação adicional; erro do CNPJ volta no campo', async () => {
    const fetchMock = mockApi({
      [ACTIVE_LIST]: list([]),
      'POST /v1/clients': [
        {
          status: 409,
          body: {
            code: 'CNPJ_TAKEN',
            message: 'x',
            fields: [{ field: 'cnpj', message: 'Já existe um cliente com este CNPJ.' }],
          },
        },
        { status: 201, body: vida },
      ],
    });
    renderWithProviders(<ClientsPage />, ANALYST);
    expect(await screen.findByText('Nenhum cliente encontrado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Novo cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cadastrar cliente' });
    await userEvent.type(within(dialog).getByLabelText(/Nome do cliente/), 'Clínica Vida Plena');
    await userEvent.type(within(dialog).getByLabelText(/CNPJ/), '11222333000181');
    expect(within(dialog).getByLabelText(/CNPJ/)).toHaveValue('11.222.333/0001-81');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar informação' }));
    await userEvent.type(within(dialog).getByLabelText('Campo'), 'Contrato');
    await userEvent.type(within(dialog).getByLabelText('Valor'), 'Mensal');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar cliente' }));
    expect(
      await within(dialog).findByText('Já existe um cliente com este CNPJ.'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar cliente' }));
    expect(await screen.findByText('Cliente cadastrado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/clients')).toEqual({
      name: 'Clínica Vida Plena',
      cnpj: '11.222.333/0001-81',
      address: '',
      notes: '',
      extraInfo: [{ key: 'Contrato', value: 'Mensal' }],
    });
  });

  it('H06: valida o formulário antes de enviar e edita o cliente', async () => {
    const fetchMock = mockApi({
      [ACTIVE_LIST]: list([vida]),
      [VIDA_REQS]: reqs([]),
      'PATCH /v1/clients/c1': { body: { ...vida, name: 'Vida Plena Ltda' } },
    });
    renderWithProviders(<ClientsPage />, ANALYST);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar cliente' });
    expect(within(dialog).getByLabelText(/CNPJ/)).toHaveValue('11.222.333/0001-81');
    await userEvent.clear(within(dialog).getByLabelText(/CNPJ/));
    await userEvent.type(within(dialog).getByLabelText(/CNPJ/), '123');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remover Contrato' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar cliente' }));
    expect(await within(dialog).findByText('O CNPJ tem 14 números.')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText(/CNPJ/));
    await userEvent.type(within(dialog).getByLabelText(/CNPJ/), '11222333000181');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar cliente' }));
    expect(await screen.findByText('Cliente atualizado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/clients/c1')).toMatchObject({ extraInfo: [] });
  });

  it('H06: arquiva (com confirmação), aba Arquivados e desarquiva', async () => {
    const archivedVida = { ...vida, archivedAt: '2026-12-10T00:00:00Z' };
    const fetchMock = mockApi({
      [ACTIVE_LIST]: list([vida]),
      [VIDA_REQS]: reqs([]),
      'POST /v1/clients/c1/archive': { body: archivedVida },
      'GET /v1/clients?page=1&pageSize=20&archived=true': list([archivedVida]),
      'DELETE /v1/clients/c1/archive': { body: vida },
    });
    renderWithProviders(<ClientsPage />, ANALYST);
    await userEvent.click(await screen.findByRole('button', { name: 'Arquivar cliente' }));
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Arquivar cliente' }));
    expect(await screen.findByText('Cliente arquivado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Arquivados/ }));
    expect(
      await screen.findByText(/requisitantes dele não abrem novos chamados/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desarquivar' }));
    expect(await screen.findByText('Cliente desarquivado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/clients/c1/archive',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('gerente exclui cliente; erro de "em uso" aparece', async () => {
    mockApi({
      [ACTIVE_LIST]: list([vida]),
      [VIDA_REQS]: reqs([]),
      'DELETE /v1/clients/c1': [
        { status: 422, body: { code: 'CLIENT_IN_USE', message: 'Arquive-o em vez de excluir.' } },
        { status: 204 },
      ],
    });
    renderWithProviders(<ClientsPage />, MANAGER);
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir cliente' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Arquive-o em vez de excluir.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir cliente' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Cliente excluído')).toBeInTheDocument();
  });

  it('H07: adiciona requisitante com convite, edita, inativa, reativa, reenvia e exclui', async () => {
    const fetchMock = mockApi({
      [ACTIVE_LIST]: list([vida]),
      [VIDA_REQS]: reqs([req({}), req({ id: 'r2', name: 'Paulo', status: 'PENDING' })]),
      'GET /v1/clients/c1/requesters?group=inactive&page=1&pageSize=20': reqs([
        req({ id: 'r3', name: 'Ivo', status: 'INACTIVE' }),
        req({ id: 'r4', status: 'ANONYMIZED', email: null, phone: null }),
      ]),
      'POST /v1/clients/c1/requesters': [
        {
          status: 409,
          body: {
            code: 'EMAIL_TAKEN',
            message: 'x',
            fields: [{ field: 'email', message: 'Já existe um usuário com este e-mail.' }],
          },
        },
        { status: 201, body: req({ id: 'r9', status: 'PENDING' }) },
      ],
      'PATCH /v1/requesters/r1': { body: req({}) },
      'PATCH /v1/requesters/r3': { body: req({ id: 'r3' }) },
      'POST /v1/users/r2/invite': { status: 204 },
      'DELETE /v1/requesters/r1': { status: 204 },
    });
    renderWithProviders(<ClientsPage />, MANAGER);

    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar requisitante' }));
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar requisitante' });
    await userEvent.type(within(dialog).getByLabelText(/Nome completo/), 'Nova Pessoa');
    await userEvent.type(within(dialog).getByLabelText(/E-mail/), 'nova@vida.test');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(
      await within(dialog).findByText('Já existe um usuário com este e-mail.'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('Requisitante adicionado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/clients/c1/requesters')).toEqual({
      name: 'Nova Pessoa',
      email: 'nova@vida.test',
      phone: '',
      sendInvite: true,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Editar Beatriz Lima' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar requisitante' });
    expect(within(dialog).queryByLabelText(/Enviar convite/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Requisitante atualizado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reenviar convite: Paulo' }));
    expect(await screen.findByText('Convite enviado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Inativar Beatriz Lima' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Inativar' }),
    );
    expect(await screen.findByText('Requisitante inativado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/requesters/r1')).toEqual({ status: 'INACTIVE' });

    await userEvent.click(screen.getByRole('button', { name: 'Excluir Beatriz Lima' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Requisitante excluído')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Inativos/ }));
    expect(await screen.findByText('Titular anonimizado #r4')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reativar Ivo' }));
    expect(await screen.findByText('Requisitante reativado')).toBeInTheDocument();
  });

  it('erro ao carregar a carteira permite tentar de novo', async () => {
    mockApi({
      [ACTIVE_LIST]: [{ status: 500, body: { message: 'Falhou' } }, list([vida])],
      [VIDA_REQS]: reqs([]),
    });
    renderWithProviders(<ClientsPage />, ANALYST);
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Clínica Vida Plena' })).toBeInTheDocument(),
    );
  });
});
