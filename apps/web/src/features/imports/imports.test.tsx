import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lastBody, mockApi, renderWithProviders } from '@/test/utils';
import { ImportDialog } from './import-dialog';

afterEach(() => vi.unstubAllGlobals());

const csv = () =>
  new File(['nome;cnpj\nAlfa;11222333000181\n'], 'clientes.csv', { type: 'text/csv' });

describe('H31: importação na tela', () => {
  it('envia o arquivo escolhido e mostra o resumo com as linhas recusadas', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'POST /v1/imports/requesters': {
        body: {
          kind: 'requesters',
          total: 3,
          created: 1,
          errors: [{ line: 3, message: 'Já existe um usuário com este e-mail.' }],
          warnings: [
            { line: 2, message: 'Cadastrado, mas o convite não foi enviado. Use "Reenviar".' },
          ],
        },
      },
    });
    renderWithProviders(<ImportDialog open onOpenChange={() => {}} />);

    expect(screen.getByText(/nome e cnpj \(obrigatórias\)/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('O que importar'), 'requesters');
    expect(screen.getByText(/recebe o convite por e-mail/)).toBeInTheDocument();

    // Sem arquivo: orienta e não chama a API.
    await user.click(screen.getByRole('button', { name: 'Importar arquivo' }));
    expect(screen.getByText('Escolha um arquivo .csv ou .xlsx.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.upload(screen.getByLabelText('Arquivo'), csv());
    await user.click(screen.getByRole('button', { name: 'Importar arquivo' }));

    expect(await screen.findByText('1 de 3 linhas cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('1 linha recusada')).toBeInTheDocument();
    expect(screen.getByText('Já existe um usuário com este e-mail.')).toBeInTheDocument();
    expect(screen.getByText(/convite não foi enviado/)).toBeInTheDocument();
    const sent = lastBody(fetchMock, 'POST /v1/imports/requesters') as FormData;
    expect((sent.get('file') as File).name).toBe('clientes.csv');

    await user.click(screen.getByRole('button', { name: 'Importar outro arquivo' }));
    expect(screen.getByRole('button', { name: 'Importar arquivo' })).toBeInTheDocument();
  });

  it('mostra o erro do arquivo devolvido pela API', async () => {
    const user = userEvent.setup();
    mockApi({
      'POST /v1/imports/clients': {
        status: 422,
        body: {
          code: 'IMPORT_INVALID_FILE',
          message: 'Faltam colunas obrigatórias no cabeçalho: cnpj.',
        },
      },
    });
    renderWithProviders(<ImportDialog open onOpenChange={() => {}} />);
    await user.upload(screen.getByLabelText('Arquivo'), csv());
    await user.click(screen.getByRole('button', { name: 'Importar arquivo' }));
    expect(
      await screen.findByText('Faltam colunas obrigatórias no cabeçalho: cnpj.'),
    ).toBeInTheDocument();
  });
});
