import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { AuthGate } from './auth-gate';

const nav = vi.hoisted(() => ({ replace: vi.fn(), pathname: '/' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => nav.pathname,
}));

describe('portão de autenticação', () => {
  beforeEach(() => {
    nav.replace.mockReset();
    nav.pathname = '/';
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sem sessão manda para o login com ?next=', async () => {
    nav.pathname = '/clients';
    mockApi({
      'GET /v1/auth/me': { status: 401, body: { code: 'UNAUTHENTICATED', message: 'x' } },
    });
    renderWithProviders(<AuthGate>conteúdo</AuthGate>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/login?next=%2Fclients'));
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('interno vê o shell com barra lateral e sai', async () => {
    const fetchMock = mockApi({
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
      'POST /v1/auth/logout': { status: 204 },
    });
    renderWithProviders(<AuthGate>conteúdo</AuthGate>);
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
    expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole('button', { name: 'Sair' })[0]!);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/login'));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('requisitante fora do portal é redirecionado', async () => {
    mockApi({
      'GET /v1/auth/me': { body: { user: { ...sampleUser, role: 'REQUESTER' }, permissions: [] } },
    });
    renderWithProviders(<AuthGate>conteúdo</AuthGate>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/portal'));
  });

  it('requisitante no portal vê o shell do portal', async () => {
    nav.pathname = '/portal';
    mockApi({
      'GET /v1/auth/me': { body: { user: { ...sampleUser, role: 'REQUESTER' }, permissions: [] } },
    });
    renderWithProviders(<AuthGate>portal</AuthGate>);
    expect(await screen.findByText('portal')).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('erro ao carregar a sessão permite tentar de novo', async () => {
    mockApi({
      'GET /v1/auth/me': [
        { status: 500, body: {} },
        { body: { user: sampleUser, permissions: [] } },
      ],
    });
    renderWithProviders(<AuthGate>conteúdo</AuthGate>);
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });
});
