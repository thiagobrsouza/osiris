import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ApiTokensPage } from './api-tokens-page';
import type { ApiTokenView } from './types';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/api-tokens',
  useRouter: () => ({ replace: vi.fn() }),
}));

const seedMe =
  (role: string, permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role }, permissions });

const TOKEN: ApiTokenView = {
  id: 't1',
  name: 'Zabbix',
  prefix: 'osr_AbCdEf',
  scopes: ['read'],
  allClients: false,
  clients: [{ id: 'c1', name: 'Acme' }],
  expiresAt: '2027-01-11T03:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  createdAt: '2026-12-01T12:00:00Z',
  createdBy: { id: 'u1', name: 'Rita' },
  status: 'ACTIVE',
};

describe('H21: tela de tokens de API', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cria o token, mostra o valor uma única vez e revoga', async () => {
    const fetchMock = mockApi({
      'GET /v1/api-tokens': [
        { body: [TOKEN] },
        { body: [TOKEN] },
        { body: [{ ...TOKEN, status: 'REVOKED' }] },
      ],
      'GET /v1/users/client-options': {
        body: [
          { id: 'c1', name: 'Acme' },
          { id: 'c2', name: 'Beta' },
        ],
      },
      'POST /v1/api-tokens': {
        status: 201,
        body: { token: 'osr_segredo-de-exemplo', apiToken: TOKEN },
      },
      'POST /v1/api-tokens/t1/revoke': { status: 201, body: { ...TOKEN, status: 'REVOKED' } },
    });
    renderWithProviders(<ApiTokensPage />, seedMe('ADMIN', ['apiTokens:manage']));
    const row = (await screen.findByText('Zabbix')).closest('tr')!;
    expect(within(row).getByText('Acme')).toBeInTheDocument();
    expect(within(row).getByText('10/01/2027')).toBeInTheDocument();
    expect(within(row).getByText('Nunca')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Novo token' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar token' }));
    expect(
      await within(dialog).findByText('Escolha os clientes ou marque "Todos os clientes".'),
    ).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/Nome/), 'Zabbix');
    await userEvent.click(within(dialog).getByLabelText(/Abrir e atualizar chamados/));
    await userEvent.click(await within(dialog).findByLabelText('Beta'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar token' }));
    expect(await within(dialog).findByLabelText('Token')).toHaveTextContent(
      'osr_segredo-de-exemplo',
    );
    expect(lastBody(fetchMock, 'POST /v1/api-tokens')).toEqual({
      name: 'Zabbix',
      scopes: ['read', 'tickets:write'],
      allClients: false,
      clientIds: ['c2'],
      expiresOn: null,
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Já copiei' }));
    expect(screen.queryByText('osr_segredo-de-exemplo')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Revogar Zabbix' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revogar' }),
    );
    expect(await screen.findByText('Token revogado')).toBeInTheDocument();
    expect(await screen.findByText('Revogado')).toBeInTheDocument();
  });

  it('gerente vê acesso restrito', () => {
    mockApi({});
    renderWithProviders(<ApiTokensPage />, seedMe('MANAGER', ['settings:system']));
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
  });
});
