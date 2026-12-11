import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { CatalogPage } from './catalog-page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/assets/catalog',
  useRouter: () => ({ replace: vi.fn() }),
}));

const TYPES = [{ id: 't1', name: 'Notebook', notes: null, modelCount: 1 }];
const MAKERS = [{ id: 'm1', name: 'Dell', notes: 'Parceiro', modelCount: 1 }];
const MODELS = [
  {
    id: 'mo1',
    name: 'Latitude 5440',
    notes: null,
    manufacturer: { id: 'm1', name: 'Dell' },
    type: { id: 't1', name: 'Notebook' },
    assetCount: 2,
    licenseCount: 0,
  },
];
const as =
  (role: 'ANALYST' | 'MANAGER', permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role }, permissions });
const base = () => ({
  'GET /v1/catalog/types': { body: TYPES },
  'GET /v1/catalog/manufacturers': { body: MAKERS },
  'GET /v1/catalog/models': { body: MODELS },
});

describe('H22: tela do catálogo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cadastra modelo escolhendo fabricante e tipo; nome duplicado volta no campo', async () => {
    const fetchMock = mockApi({
      ...base(),
      'POST /v1/catalog/models': [
        {
          status: 409,
          body: {
            status: 409,
            code: 'NAME_TAKEN',
            message: 'x',
            fields: [{ field: 'name', message: 'Este fabricante já tem um modelo com este nome.' }],
          },
        },
        { status: 201, body: MODELS[0] },
      ],
    });
    renderWithProviders(<CatalogPage />, as('ANALYST', ['inventory:write']));
    expect(await screen.findByText('Notebook')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir Notebook' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Modelos/ }));
    expect(await screen.findByText('2 ativo(s) · 0 licença(s)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Novo modelo' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Nome/), 'Latitude 5440');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Escolha o fabricante.')).toBeInTheDocument();
    await userEvent.selectOptions(within(dialog).getByLabelText(/Fabricante/), 'm1');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Tipo/), 't1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(
      await within(dialog).findByText('Este fabricante já tem um modelo com este nome.'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Item salvo')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/catalog/models')).toEqual({
      name: 'Latitude 5440',
      notes: '',
      manufacturerId: 'm1',
      typeId: 't1',
    });
  });

  it('gerente exclui; item em uso mostra a lista do que o usa', async () => {
    mockApi({
      ...base(),
      'DELETE /v1/catalog/manufacturers/m1': {
        status: 422,
        body: {
          status: 422,
          code: 'CATALOG_IN_USE',
          message: '"Dell" é usado por 1 modelo.',
          usedBy: ['Modelo Dell Latitude 5440'],
        },
      },
    });
    renderWithProviders(<CatalogPage />, as('MANAGER', ['inventory:write', 'inventory:delete']));
    await userEvent.click(await screen.findByRole('tab', { name: /Fabricantes/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir Dell' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    const blocked = await screen.findByRole('dialog', { name: 'Não é possível excluir' });
    expect(within(blocked).getByText('Modelo Dell Latitude 5440')).toBeInTheDocument();
  });

  it('sem tipo ou fabricante, não deixa criar modelo', async () => {
    mockApi({ ...base(), 'GET /v1/catalog/types': { body: [] } });
    renderWithProviders(<CatalogPage />, as('ANALYST', ['inventory:write']));
    await userEvent.click(await screen.findByRole('tab', { name: /Modelos/ }));
    expect(
      await screen.findByText('Cadastre ao menos um tipo e um fabricante antes dos modelos.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo modelo' })).toBeDisabled();
  });
});
