import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ArticleEditor } from './article-editor';
import { ArticleView } from './article-view';
import { KbPage } from './kb-page';
import type { ArticlesPage, ArticleView as Article } from './types';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/kb',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const PAGE: ArticlesPage = {
  items: [
    {
      id: 'a1',
      title: 'Conexão VPN não autentica',
      category: 'Rede',
      tags: ['vpn', 'fortinet'],
      excerpt: 'O cliente FortiClient recusa a senha.',
      author: { id: 'u1', name: 'Ana' },
      updatedAt: '2027-01-05T12:00:00Z',
    },
  ],
  page: 1,
  pageSize: 20,
  total: 1,
  categories: [
    { name: 'Rede', count: 1 },
    { name: 'Contas', count: 2 },
  ],
};

const ARTICLE: Article = {
  id: 'a1',
  title: 'Conexão VPN não autentica',
  category: 'Rede',
  tags: ['vpn'],
  contentMd: '## Solução\nRenove o **certificado**.\n<script>alert(1)</script>',
  author: { id: 'u1', name: 'Ana' },
  updatedBy: { id: 'u2', name: 'Gil' },
  createdAt: '2027-01-01T12:00:00Z',
  updatedAt: '2027-01-05T12:00:00Z',
};

const seedMe =
  (permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions });

describe('H26: telas da base de conhecimento', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
  });

  it('busca com atraso, filtra por categoria e tag', async () => {
    mockApi({
      'GET /v1/kb?page=1&pageSize=20': { body: PAGE },
      'GET /v1/kb?page=1&pageSize=20&search=conexao': { body: PAGE },
      'GET /v1/kb?page=1&pageSize=20&search=conexao&category=Contas': {
        body: { ...PAGE, items: [], total: 0 },
      },
      'GET /v1/kb?page=1&pageSize=20&search=conexao&category=Contas&tag=vpn': {
        body: { ...PAGE, items: [], total: 0 },
      },
    });
    renderWithProviders(<KbPage />, seedMe(['kb:write']));
    expect(await screen.findByRole('link', { name: 'Conexão VPN não autentica' })).toHaveAttribute(
      'href',
      '/kb/a1',
    );
    expect(screen.getByText('Ana · atualizado em 05/01/2027')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Buscar por título, conteúdo ou tag'), 'conexao');
    expect(await screen.findByText('1 artigo')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Categorias' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Contas 2' }));
    expect(await screen.findByText('Nenhum artigo encontrado')).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Contas 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('artigo exibido sanitizado; só quem pode exclui', async () => {
    mockApi({ 'GET /v1/kb/a1': { body: ARTICLE }, 'DELETE /v1/kb/a1': { status: 204 } });
    const { container, unmount } = renderWithProviders(
      <ArticleView id="a1" />,
      seedMe(['kb:write']),
    );
    expect(await screen.findByRole('heading', { name: 'Solução' })).toBeInTheDocument();
    expect(screen.getByText('certificado').tagName).toBe('STRONG');
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('Última edição por Gil em 05/01/2027')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<ArticleView id="a1" />, seedMe(['kb:write', 'kb:delete']));
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );
    expect(await screen.findByText('Artigo excluído')).toBeInTheDocument();
    expect(push).toHaveBeenCalledWith('/kb');
  });

  it('editor: valida, mostra a prévia e publica com tags normalizadas', async () => {
    const fetchMock = mockApi({
      'GET /v1/kb?pageSize=1': { body: PAGE },
      'POST /v1/kb': { status: 201, body: { ...ARTICLE, id: 'a9' } },
    });
    renderWithProviders(<ArticleEditor />, seedMe(['kb:write']));
    await userEvent.click(screen.getByRole('button', { name: 'Publicar artigo' }));
    expect(await screen.findByText('Informe o título.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Título/), 'Trocar toner');
    await userEvent.type(screen.getByLabelText(/Categoria/), 'Impressão');
    await userEvent.type(screen.getByLabelText(/Tags/), 'Toner, impressora , toner');
    await userEvent.type(
      screen.getByRole('textbox', { name: /Conteúdo/ }),
      '# Passos{enter}Abra a **tampa**.',
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Visualizar' }));
    const preview = screen.getByRole('region', { name: 'Visualizar' });
    expect(within(preview).getByRole('heading', { name: 'Passos' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Publicar artigo' }));
    expect(await screen.findByText('Artigo publicado')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/kb')).toEqual({
      title: 'Trocar toner',
      category: 'Impressão',
      tags: ['toner', 'impressora'],
      contentMd: '# Passos\nAbra a **tampa**.',
    });
    expect(push).toHaveBeenCalledWith('/kb/a9');
  });
});
