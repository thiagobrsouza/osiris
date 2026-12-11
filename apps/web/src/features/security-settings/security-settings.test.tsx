import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { SecuritySettingsPage } from './security-settings-page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/security',
  useRouter: () => ({ replace: vi.fn() }),
}));

const seedMe =
  (role: string, permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role }, permissions });

describe('H20: tela de segurança', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('valida a senha mínima ≥ 12 e salva', async () => {
    const fetchMock = mockApi({
      'GET /v1/settings/security': {
        body: {
          passwordMinLength: 12,
          sessionIdleMinutes: 480,
          maxLoginAttempts: 5,
          lockMinutes: 15,
        },
      },
      'PUT /v1/settings/security': (body) => ({ body }),
    });
    renderWithProviders(<SecuritySettingsPage />, seedMe('ADMIN', ['settings:security']));
    const min = await screen.findByLabelText(/Tamanho mínimo da senha/);
    expect(min).toHaveValue(12);
    await userEvent.clear(min);
    await userEvent.type(min, '10');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar segurança' }));
    expect(
      await screen.findByText('A senha mínima precisa ter pelo menos 12 caracteres.'),
    ).toBeInTheDocument();

    await userEvent.clear(min);
    await userEvent.type(min, '16');
    const attempts = screen.getByLabelText(/Tentativas erradas/);
    await userEvent.clear(attempts);
    await userEvent.type(attempts, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar segurança' }));
    expect(await screen.findByText('Configurações de segurança salvas')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PUT /v1/settings/security')).toEqual({
      passwordMinLength: 16,
      sessionIdleMinutes: 480,
      maxLoginAttempts: 3,
      lockMinutes: 15,
    });
  });

  it('gerente vê acesso restrito', () => {
    mockApi({});
    renderWithProviders(<SecuritySettingsPage />, seedMe('MANAGER', ['settings:system']));
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
  });
});
