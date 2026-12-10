import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelloStatus } from './hello-status';

function mockFetch(...responses: Array<{ status: number; body: unknown }>) {
  const fn = vi.fn();
  for (const r of responses) {
    fn.mockResolvedValueOnce(new Response(JSON.stringify(r.body), { status: r.status }));
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('HelloStatus', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra carregando e depois a mensagem vinda do banco', async () => {
    const fetchMock = mockFetch({
      status: 200,
      body: { message: 'Osiris conectado ao banco de dados.', database: 'ok' },
    });
    render(<HelloStatus />);
    expect(screen.getByText('Consultando a API…')).toBeInTheDocument();
    expect(await screen.findByText('Osiris conectado ao banco de dados.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/hello',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });

  it('mostra o erro da API e permite tentar de novo', async () => {
    mockFetch(
      { status: 404, body: { status: 404, code: 'SEED_MISSING', message: 'Rode run setup.' } },
      { status: 200, body: { message: 'Ok agora', database: 'ok' } },
    );
    render(<HelloStatus />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Rode run setup.');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.getByText('Ok agora')).toBeInTheDocument());
  });

  it('usa mensagem padrão quando a resposta de erro não é JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('falha', { status: 502 })));
    render(<HelloStatus />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Erro 502');
  });

  it('trata falha de rede', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('rede indisponível')));
    render(<HelloStatus />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor');
  });
});
