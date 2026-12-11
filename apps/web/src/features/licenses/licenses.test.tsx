import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetsPageView } from '@/features/assets/assets-page';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { LicensesPageView } from './licenses-page';
import type { LicenseView } from './types';

vi.mock('next/navigation', () => ({
  usePathname: () => '/licenses',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const license = (over: Partial<LicenseView> = {}): LicenseView => ({
  id: 'l1',
  name: 'Microsoft 365 E3',
  serialKey: 'M365-4410',
  quantity: 50,
  used: 36,
  available: 14,
  entryDate: '2025-12-27',
  expiryDate: '2026-12-27',
  notes: null,
  archivedAt: null,
  situation: 'expiring',
  client: { id: 'c1', name: 'Vida Plena' },
  model: { id: 'm1', name: 'Microsoft 365', manufacturer: 'Microsoft' },
  ...over,
});
const page = (items: LicenseView[]) => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  totals: {
    seats: 125,
    available: 39,
    expiringSoon: 2,
    counts: { all: 5, available: 2, expiring: 2, exhausted: 1, expired: 0, archived: 0 },
  },
});
const as =
  (permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'ANALYST' }, permissions });
const clients = {
  'GET /v1/clients?archived=false&pageSize=100': {
    body: {
      items: [{ id: 'c1', name: 'Vida Plena' }],
      page: 1,
      pageSize: 100,
      total: 1,
      totals: { active: 1, archived: 0 },
    },
  },
  'GET /v1/catalog/models': {
    body: [
      {
        id: 'm1',
        name: 'Microsoft 365',
        notes: null,
        manufacturer: { id: 'mk', name: 'Microsoft' },
        type: { id: 't', name: 'Software' },
        assetCount: 0,
        licenseCount: 1,
      },
    ],
  },
};
const assetsPage = {
  items: [
    { id: 'a1', code: 'AST-0001', name: 'NB-01', client: { id: 'c1', name: 'Vida Plena' } },
    { id: 'a2', code: 'AST-0002', name: 'NB-02', client: { id: 'c1', name: 'Vida Plena' } },
  ],
  page: 1,
  pageSize: 100,
  total: 2,
  totals: {},
};

describe('H24: telas de licenças', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra totais, disponíveis/total e situação; cadastra com validação de quantidade', async () => {
    const fetchMock = mockApi({
      ...clients,
      'GET /v1/licenses?page=1&pageSize=20': { body: page([license()]) },
      'POST /v1/licenses': { status: 201, body: license({ id: 'l2' }) },
    });
    renderWithProviders(<LicensesPageView />, as(['inventory:write']));
    const row = (await screen.findByText('Microsoft 365 E3')).closest('tr')!;
    expect(within(row).getByText('14 / 50 disp.')).toBeInTheDocument();
    expect(within(row).getByText('A vencer')).toBeInTheDocument();
    expect(screen.getByText('125')).toBeInTheDocument();
    expect(screen.getByText('39')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Excluir Microsoft 365 E3' }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Nova licença' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Software/), 'Adobe CC');
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Cliente/),
      await within(dialog).findByRole('option', { name: 'Vida Plena' }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Modelo/),
      await within(dialog).findByRole('option', { name: 'Software · Microsoft Microsoft 365' }),
    );
    const qty = within(dialog).getByLabelText(/Quantidade/);
    await userEvent.clear(qty);
    await userEvent.type(qty, '0');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar licença' }));
    expect(await within(dialog).findByText('A quantidade mínima é 1.')).toBeInTheDocument();
    await userEvent.clear(qty);
    await userEvent.type(qty, '10');
    await userEvent.type(within(dialog).getByLabelText(/Data de expiração/), '2027-06-30');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar licença' }));
    expect(await screen.findByText('Licença salva')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/licenses')).toMatchObject({
      name: 'Adobe CC',
      quantity: 10,
      clientId: 'c1',
      modelId: 'm1',
      expiryDate: '2027-06-30',
    });
  });

  it('associa licenças selecionadas a ativos; sem saldo mostra o erro e nada muda', async () => {
    const fetchMock = mockApi({
      'GET /v1/licenses?page=1&pageSize=20': {
        body: page([license(), license({ id: 'l3', name: 'Antivírus', situation: 'available' })]),
      },
      'GET /v1/assets?clientId=c1&pageSize=100&sort=name&dir=asc': { body: assetsPage },
      'POST /v1/licenses/assign': [
        {
          status: 422,
          body: {
            status: 422,
            code: 'NO_SEATS',
            message: 'Sem licenças disponíveis. "Antivírus" tem 1 de 5; foram pedidos 2.',
          },
        },
        { body: { created: 2 } },
      ],
      ...clients,
    });
    renderWithProviders(<LicensesPageView />, as(['inventory:write']));
    await userEvent.click(await screen.findByLabelText('Selecionar Microsoft 365 E3'));
    await userEvent.click(screen.getByLabelText('Selecionar Antivírus'));
    expect(screen.getByText('2 licenças selecionadas')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Associar a ativos' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associar a ativos' });
    expect(
      within(dialog).getByText('Cada ativo selecionado deduzirá 1 unidade do saldo disponível.'),
    ).toBeInTheDocument();
    await userEvent.click(await within(dialog).findByLabelText('AST-0001 NB-01'));
    await userEvent.click(within(dialog).getByLabelText('AST-0002 NB-02'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Associar' }));
    expect(await within(dialog).findByText(/Sem licenças disponíveis/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Associar' }));
    expect(await screen.findByText('2 associações feitas')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/licenses/assign')).toEqual({
      licenseIds: ['l1', 'l3'],
      assetIds: ['a1', 'a2'],
    });
  });

  it('licenças de clientes diferentes não são associadas em lote', async () => {
    mockApi({
      'GET /v1/licenses?page=1&pageSize=20': {
        body: page([
          license(),
          license({ id: 'l4', name: 'Outra', client: { id: 'c2', name: 'Horizonte' } }),
        ]),
      },
      ...clients,
    });
    renderWithProviders(<LicensesPageView />, as(['inventory:write']));
    await userEvent.click(await screen.findByLabelText('Selecionar Microsoft 365 E3'));
    await userEvent.click(screen.getByLabelText('Selecionar Outra'));
    await userEvent.click(screen.getByRole('button', { name: 'Associar a ativos' }));
    expect(
      await screen.findByText('Selecione licenças de um mesmo cliente para associar em lote.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('H23: ativos selecionados → "Vincular licenças"', async () => {
    const fetchMock = mockApi({
      ...clients,
      'GET /v1/catalog/types': { body: [] },
      'GET /v1/catalog/manufacturers': { body: [] },
      'GET /v1/assets?page=1&pageSize=20': {
        body: {
          ...assetsPage,
          items: assetsPage.items.map((a) => ({
            ...a,
            number: 1,
            serial: null,
            status: 'IN_OPERATION',
            entryDate: '2026-01-01',
            expiryDate: null,
            notes: null,
            archivedAt: null,
            situation: 'valid',
            model: { id: 'm1', name: 'Latitude', manufacturer: 'Dell', type: 'Notebook' },
            owner: null,
            licenseCount: 0,
          })),
          totals: { active: 2, valid: 2, expiring: 0, expired: 0, archived: 0 },
        },
      },
      'GET /v1/licenses?clientId=c1&pageSize=100': { body: page([license()]) },
      'POST /v1/licenses/assign': { body: { created: 2 } },
    });
    renderWithProviders(<AssetsPageView />, as(['inventory:write']));
    await userEvent.click(await screen.findByLabelText('Selecionar AST-0001'));
    await userEvent.click(screen.getByLabelText('Selecionar AST-0002'));
    await userEvent.click(screen.getByRole('button', { name: 'Vincular licenças' }));
    const dialog = await screen.findByRole('dialog', { name: 'Vincular licenças cadastradas' });
    expect(await within(dialog).findByText('14 / 50 disp.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByLabelText('Microsoft 365 E3'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Vincular' }));
    expect(await screen.findByText('2 associações feitas')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/licenses/assign')).toEqual({
      licenseIds: ['l1'],
      assetIds: ['a1', 'a2'],
    });
  });
});
