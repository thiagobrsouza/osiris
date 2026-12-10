import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { SettingsRedirect } from './settings-redirect';
import type { InternalUser, UsersPage as Page } from './types';
import { UsersPage } from './users-page';

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/users',
  useRouter: () => ({ replace: nav.replace }),
}));

const admin = { ...sampleUser, id: 'adm', role: 'ADMIN' as const };
const asAdmin = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, { user: admin, permissions: [] });

function user(over: Partial<InternalUser>): InternalUser {
  return {
    id: 'u1',
    name: 'Ana Analista',
    email: 'ana@osiris.test',
    role: 'ANALYST',
    status: 'ACTIVE',
    allClients: true,
    clients: [],
    mfaEnabled: false,
    mfaRequired: false,
    lastLoginAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    ...over,
  };
}

function page(items: InternalUser[], total = items.length): Page {
  return {
    items,
    page: 1,
    pageSize: 20,
    total,
    totals: { total: 7, active: 4, pending: 2, archived: 1 },
  };
}

const OPTIONS = [
  { id: 'c1', name: 'Clínica Vida Plena' },
  { id: 'c2', name: 'Construtora Horizonte' },
];

describe('H05: Configurações › Usuários', () => {
  beforeEach(() => nav.replace.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it('mostra totais, perfis, clientes visíveis e status', async () => {
    mockApi({
      'GET /v1/users?page=1&pageSize=20': {
        body: page([
          user({}),
          user({
            id: 'u2',
            name: 'Bruno',
            role: 'MANAGER',
            status: 'PENDING',
            allClients: false,
            clients: OPTIONS,
          }),
          user({ id: 'u3', name: 'Caio', allClients: false, clients: [] }),
        ]),
      },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Todos os clientes')).toBeInTheDocument();
    expect(
      within(table).getByText('Clínica Vida Plena, Construtora Horizonte'),
    ).toBeInTheDocument();
    expect(within(table).getByText('Nenhum cliente')).toBeInTheDocument();
    expect(within(table).getByText('Pendente')).toBeInTheDocument();
    expect(within(table).getByText('Gerente')).toBeInTheDocument();
    expect(screen.getByText('Convites pendentes').nextSibling).toHaveTextContent('2');
  });

  it('filtra por perfil, status e busca (com espera de digitação)', async () => {
    const fetchMock = mockApi({
      'GET /v1/users?page=1&pageSize=20': { body: page([user({})]) },
      'GET /v1/users?page=1&pageSize=20&role=MANAGER': { body: page([]) },
      'GET /v1/users?page=1&pageSize=20&role=MANAGER&status=ARCHIVED': { body: page([]) },
      'GET /v1/users?page=1&pageSize=20&search=ana&role=MANAGER&status=ARCHIVED': {
        body: page([user({})]),
      },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await screen.findByRole('table');
    await userEvent.selectOptions(screen.getByLabelText('Perfil'), 'MANAGER');
    expect(await screen.findByText('Nenhum usuário encontrado')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'ARCHIVED');
    await userEvent.type(screen.getByLabelText('Buscar por nome ou e-mail'), 'ana');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain(
        '/api/v1/users?page=1&pageSize=20&search=ana&role=MANAGER&status=ARCHIVED',
      ),
    );
  });

  it('cadastra usuário com clientes escolhidos e convite', async () => {
    const fetchMock = mockApi({
      'GET /v1/users?page=1&pageSize=20': { body: page([]) },
      'GET /v1/users/client-options': { body: OPTIONS },
      'POST /v1/users': [
        {
          status: 409,
          body: {
            code: 'EMAIL_TAKEN',
            message: 'Já existe',
            fields: [{ field: 'email', message: 'Já existe um usuário com este e-mail.' }],
          },
        },
        { status: 201, body: user({}) },
      ],
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Novo usuário' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cadastrar usuário' });
    await userEvent.type(within(dialog).getByLabelText(/Nome completo/), 'Lucas Ferreira');
    await userEvent.type(within(dialog).getByLabelText(/E-mail/), 'lucas@osiris.test');
    await userEvent.selectOptions(within(dialog).getByLabelText('Perfil no sistema'), 'MANAGER');
    await userEvent.click(within(dialog).getByLabelText('Todos os clientes'));
    await userEvent.click(await within(dialog).findByLabelText('Construtora Horizonte'));
    await userEvent.click(within(dialog).getByLabelText(/Exigir verificação/));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(
      await within(dialog).findByText('Já existe um usuário com este e-mail.'),
    ).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await screen.findByText('Usuário cadastrado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/users')).toEqual({
      name: 'Lucas Ferreira',
      email: 'lucas@osiris.test',
      role: 'MANAGER',
      mfaRequired: true,
      sendInvite: true,
      allClients: false,
      clientIds: ['c2'],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('valida campos obrigatórios no formulário', async () => {
    const fetchMock = mockApi({
      'GET /v1/users?page=1&pageSize=20': { body: page([]) },
      'GET /v1/users/client-options': { body: [] },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Novo usuário' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(dialog).findByText('Informe o nome.')).toBeInTheDocument();
    expect(within(dialog).getByText('E-mail inválido.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    await userEvent.selectOptions(within(dialog).getByLabelText('Perfil no sistema'), 'ADMIN');
    expect(within(dialog).getByText('Administradores veem todos os clientes.')).toBeInTheDocument();
  });

  it('edita: arquiva, e o último admin mostra o bloqueio da API', async () => {
    const fetchMock = mockApi({
      'GET /v1/users?page=1&pageSize=20': {
        body: page([user({}), user({ id: 'adm', name: 'Admin Único', role: 'ADMIN' })]),
      },
      'GET /v1/users/client-options': { body: OPTIONS },
      'PATCH /v1/users/u1': { body: user({ status: 'ARCHIVED' }) },
      'PATCH /v1/users/adm': {
        status: 422,
        body: { code: 'LAST_ADMIN', message: 'Este é o único administrador ativo.' },
      },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Ana Analista' }));
    let dialog = await screen.findByRole('dialog', { name: 'Editar usuário' });
    await userEvent.selectOptions(within(dialog).getByLabelText(/^Status/), 'ARCHIVED');
    expect(within(dialog).getByText(/sessões abertas são encerradas/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Alterações salvas')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/users/u1')).toMatchObject({
      status: 'ARCHIVED',
      allClients: true,
      clientIds: [],
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Editar Admin Único' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar usuário' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Perfil no sistema'), 'MANAGER');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect(
      await within(dialog).findByText('Este é o único administrador ativo.'),
    ).toBeInTheDocument();
  });

  it('pendente: reenviar convite; MFA ativo: redefinir', async () => {
    const fetchMock = mockApi({
      'GET /v1/users?page=1&pageSize=20': {
        body: page([
          user({ status: 'PENDING' }),
          user({ id: 'u2', name: 'Bia', mfaEnabled: true }),
        ]),
      },
      'GET /v1/users/client-options': { body: OPTIONS },
      'POST /v1/users/u1/invite': { status: 204 },
      'POST /v1/users/u2/mfa/reset': { status: 204 },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Ana Analista' }));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Fica pendente até a pessoa ativar/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reenviar convite' }));
    expect(await screen.findByText('Convite enviado')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Editar Bia' }));
    dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Redefinir verificação em duas etapas' }),
    );
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Redefinir verificação em duas etapas' }),
    );
    expect(await screen.findByText('Verificação em duas etapas redefinida')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/users/u2/mfa/reset',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('erro ao carregar permite tentar de novo; paginação aparece com muitos itens', async () => {
    mockApi({
      'GET /v1/users?page=1&pageSize=20': [
        { status: 500, body: { message: 'Falhou' } },
        { body: page([user({})], 45) },
      ],
      'GET /v1/users?page=2&pageSize=20': {
        body: { ...page([user({ id: 'u9', name: 'Página Dois' })], 45), page: 2 },
      },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    await screen.findByRole('table');
    await userEvent.click(screen.getByRole('button', { name: /Próxima/ }));
    expect(await screen.findByText('Página Dois')).toBeInTheDocument();
  });

  it('não admin vê acesso restrito; /settings leva à aba certa', async () => {
    renderWithProviders(<UsersPage />, (c) =>
      c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions: [] }),
    );
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
    renderWithProviders(<SettingsRedirect />, (c) =>
      c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions: [] }),
    );
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/profile'));
    renderWithProviders(<SettingsRedirect />, asAdmin);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/settings/users'));
  });
});
