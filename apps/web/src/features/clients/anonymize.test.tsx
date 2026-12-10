import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { UsersPage } from '@/features/users/users-page';
import { ClientsPage } from './clients-page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/clients',
  useRouter: () => ({ replace: vi.fn() }),
}));

const ADMIN_PERMISSIONS = [
  'clients:read',
  'clients:write',
  'clients:delete',
  'requesters:manage',
  'requesters:delete',
  'privacy:anonymize',
  'users:manage',
];
const asAdmin = (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
  c.setQueryData(ME_QUERY_KEY, {
    user: { ...sampleUser, role: 'ADMIN' },
    permissions: ADMIN_PERMISSIONS,
  });

const client = {
  id: 'c1',
  name: 'Vida',
  cnpj: '11222333000181',
  address: null,
  notes: null,
  extraInfo: [],
  archivedAt: null,
  createdAt: '',
  requesterCount: 1,
};
const requester = {
  id: 'r1',
  clientId: 'c1',
  name: 'Beatriz Lima',
  email: 'b@vida.test',
  phone: null,
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: '',
};

describe('H08: anonimização na tela', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('admin anonimiza requisitante só depois de digitar a confirmação', async () => {
    const fetchMock = mockApi({
      'GET /v1/clients?page=1&pageSize=20&archived=false': {
        body: {
          items: [client],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { active: 1, archived: 0 },
        },
      },
      'GET /v1/clients/c1/requesters?group=current&page=1&pageSize=20': {
        body: {
          items: [requester],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { current: 1, inactive: 0 },
        },
      },
      'POST /v1/users/r1/anonymize': {
        body: { id: 'r1', name: 'Titular anonimizado #r1', status: 'ANONYMIZED' },
      },
    });
    renderWithProviders(<ClientsPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Anonimizar Beatriz Lima' }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Anonimizar' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/digite ANONIMIZAR/), 'ANONIMIZAR');
    await userEvent.click(confirm);
    expect(await screen.findByText('Titular anonimizado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/users/r1/anonymize',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('sem a permissão, a ação não aparece', async () => {
    mockApi({
      'GET /v1/clients?page=1&pageSize=20&archived=false': {
        body: {
          items: [client],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { active: 1, archived: 0 },
        },
      },
      'GET /v1/clients/c1/requesters?group=current&page=1&pageSize=20': {
        body: {
          items: [requester],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { current: 1, inactive: 0 },
        },
      },
    });
    renderWithProviders(<ClientsPage />, (c) =>
      c.setQueryData(ME_QUERY_KEY, {
        user: sampleUser,
        permissions: ['clients:read', 'requesters:manage'],
      }),
    );
    await screen.findByRole('button', { name: 'Editar Beatriz Lima' });
    expect(
      screen.queryByRole('button', { name: 'Anonimizar Beatriz Lima' }),
    ).not.toBeInTheDocument();
  });

  it('usuário interno arquivado pode ser anonimizado no modal de edição', async () => {
    const archived = {
      id: 'u1',
      name: 'Ex Analista',
      email: 'ex@osiris.test',
      role: 'ANALYST',
      status: 'ARCHIVED',
      allClients: true,
      clients: [],
      mfaEnabled: false,
      mfaRequired: false,
      lastLoginAt: null,
      createdAt: '',
    };
    mockApi({
      'GET /v1/users?page=1&pageSize=20': {
        body: {
          items: [archived],
          page: 1,
          pageSize: 20,
          total: 1,
          totals: { total: 1, active: 0, pending: 0, archived: 1 },
        },
      },
      'GET /v1/users/client-options': { body: [] },
      'POST /v1/users/u1/anonymize': { body: { id: 'u1', status: 'ANONYMIZED' } },
    });
    renderWithProviders(<UsersPage />, asAdmin);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Ex Analista' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Anonimizar titular (LGPD)' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.type(within(dialog).getByLabelText(/digite ANONIMIZAR/), 'ANONIMIZAR');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Anonimizar' }));
    expect(await screen.findByText('Titular anonimizado')).toBeInTheDocument();
  });
});
