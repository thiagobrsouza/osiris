import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { AssetDetail } from './asset-detail';
import { AssetsPageView } from './assets-page';
import type { AssetDetail as Detail, AssetView } from './types';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/assets',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const asset = (over: Partial<Detail> = {}): Detail => ({
  id: 'a1',
  number: 1,
  code: 'AST-0001',
  name: 'NB-FIN-01',
  serial: 'SN123',
  status: 'IN_OPERATION',
  entryDate: '2026-01-10',
  expiryDate: '2026-12-20',
  notes: null,
  archivedAt: null,
  situation: 'expiring',
  client: { id: 'c1', name: 'Vida Plena' },
  model: { id: 'm1', name: 'Latitude 5440', manufacturer: 'Dell', type: 'Notebook' },
  owner: { id: 'r1', name: 'Beatriz' },
  licenseCount: 1,
  licenses: [
    { id: 'l1', name: 'Microsoft 365 E3', serialKey: 'M365-4410', expiryDate: '2027-01-01' },
  ],
  ...over,
});
const page = (items: AssetView[]) => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  totals: { active: 3, valid: 1, expiring: 1, expired: 1, archived: 2 },
});
const as =
  (permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'ANALYST' }, permissions });
const options = {
  'GET /v1/clients?archived=false&pageSize=100': {
    body: {
      items: [{ id: 'c1', name: 'Vida Plena' }],
      page: 1,
      pageSize: 100,
      total: 1,
      totals: { active: 1, archived: 0 },
    },
  },
  'GET /v1/catalog/types': { body: [{ id: 't1', name: 'Notebook', notes: null, modelCount: 1 }] },
  'GET /v1/catalog/manufacturers': {
    body: [{ id: 'mk1', name: 'Dell', notes: null, modelCount: 1 }],
  },
  'GET /v1/catalog/models': {
    body: [
      {
        id: 'm1',
        name: 'Latitude 5440',
        notes: null,
        manufacturer: { id: 'mk1', name: 'Dell' },
        type: { id: 't1', name: 'Notebook' },
        assetCount: 0,
        licenseCount: 0,
      },
    ],
  },
  'GET /v1/clients/c1/requesters?group=current&pageSize=100': {
    body: { items: [{ id: 'r1', name: 'Beatriz' }] },
  },
};

describe('H23: telas de ativos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lista com situação, filtros e abas; cadastra ativo e abre o detalhe', async () => {
    const fetchMock = mockApi({
      ...options,
      'GET /v1/assets?page=1&pageSize=20': { body: page([asset()]) },
      'GET /v1/assets?page=1&pageSize=20&situation=archived': { body: page([]) },
      'GET /v1/assets?page=1&pageSize=20&status=MAINTENANCE': { body: page([]) },
      'POST /v1/assets': [
        {
          status: 400,
          body: {
            status: 400,
            code: 'VALIDATION_ERROR',
            message: 'x',
            fields: [{ field: 'name', message: 'Informe o hostname ou nome.' }],
          },
        },
        { status: 201, body: asset({ id: 'a2', code: 'AST-0002', name: 'SRV-01' }) },
      ],
    });
    renderWithProviders(<AssetsPageView />, as(['inventory:write']));
    const row = (await screen.findByRole('link', { name: 'Abrir AST-0001' })).closest('tr')!;
    expect(within(row).getByText('Vence em breve')).toBeInTheDocument();
    expect(within(row).getByText('20/12/2026')).toBeInTheDocument();
    expect(within(row).getByText('Notebook · Dell Latitude 5440')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Arquivados/ })).toHaveTextContent('2');

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'MAINTENANCE');
    expect(await screen.findByText('Nenhum ativo encontrado')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Status'), '');
    await userEvent.click(screen.getByRole('tab', { name: /Arquivados/ }));
    expect(await screen.findByText('Nenhum ativo encontrado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Novo ativo' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Hostname/), 'SRV-01');
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Cliente/),
      await within(dialog).findByRole('option', { name: 'Vida Plena' }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText(/Categoria/),
      await within(dialog).findByRole('option', { name: 'Notebook · Dell Latitude 5440' }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText('Responsável'),
      await within(dialog).findByRole('option', { name: 'Beatriz' }),
    );
    const entry = within(dialog).getByLabelText(/Data de entrada/);
    await userEvent.clear(entry);
    await userEvent.type(entry, '2026-03-01');
    await userEvent.type(within(dialog).getByLabelText(/Garantia/), '2026-02-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar ativo' }));
    expect(
      await within(dialog).findByText('A garantia não pode ser anterior à data de entrada.'),
    ).toBeInTheDocument();

    const expiry = within(dialog).getByLabelText(/Garantia/);
    await userEvent.clear(expiry);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar ativo' }));
    expect(await within(dialog).findByText('Informe o hostname ou nome.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar ativo' }));
    expect(await screen.findByText('Ativo salvo')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/assets')).toEqual({
      name: 'SRV-01',
      clientId: 'c1',
      modelId: 'm1',
      ownerId: 'r1',
      serial: '',
      status: 'IN_OPERATION',
      entryDate: '2026-03-01',
      expiryDate: null,
      notes: '',
    });
    expect(push).toHaveBeenCalledWith('/assets/a2');
  });

  it('detalhe mostra dados e licenças; arquiva e desarquiva; analista não vê Excluir', async () => {
    const fetchMock = mockApi({
      'GET /v1/assets/a1': [
        { body: asset() },
        { body: asset({ archivedAt: '2026-12-11T10:00:00Z', situation: 'archived' }) },
        { body: asset() },
      ],
      'POST /v1/assets/a1/archive': {
        body: asset({ archivedAt: '2026-12-11T10:00:00Z', situation: 'archived' }),
      },
      'POST /v1/assets/a1/unarchive': { body: asset() },
    });
    renderWithProviders(<AssetDetail id="a1" />, as(['inventory:write']));
    expect(await screen.findByRole('heading', { name: 'NB-FIN-01' })).toBeInTheDocument();
    expect(screen.getByText('Microsoft 365 E3')).toBeInTheDocument();
    expect(screen.getByText('Beatriz')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Arquivar' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Arquivar' }),
    );
    expect(
      await screen.findByText('Ativo arquivado: fora das listas padrão e dos alertas.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desarquivar' }));
    expect(await screen.findByText('Ativo desarquivado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/assets/a1/unarchive',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('gerente exclui o ativo e volta para a lista', async () => {
    mockApi({ 'GET /v1/assets/a1': { body: asset() }, 'DELETE /v1/assets/a1': { status: 204 } });
    renderWithProviders(<AssetDetail id="a1" />, as(['inventory:write', 'inventory:delete']));
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Ativo excluído')).toBeInTheDocument();
    expect(push).toHaveBeenCalledWith('/assets');
  });
});
