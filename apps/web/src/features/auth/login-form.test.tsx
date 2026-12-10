import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ME_QUERY_KEY } from '@/lib/session';
import { LoginForm } from './login-form';

const router = vi.hoisted(() => ({ replace: vi.fn(), params: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: router.replace }),
  useSearchParams: () => router.params,
}));

async function fillCredentials(email = 'mariana@osiris.test', password = 'senha-correta-123') {
  await userEvent.type(screen.getByLabelText('E-mail'), email);
  await userEvent.type(screen.getByLabelText('Senha'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('H01/H04: tela de login', () => {
  beforeEach(() => {
    router.replace.mockReset();
    router.params = new URLSearchParams();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('H01: entra e vai para a tela inicial do perfil', async () => {
    const fetchMock = mockApi({
      'POST /v1/auth/login': { body: { user: { ...sampleUser, role: 'REQUESTER' } } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/portal'));
    expect(lastBody(fetchMock, 'POST /v1/auth/login')).toEqual({
      email: 'mariana@osiris.test',
      password: 'senha-correta-123',
    });
  });

  it('após sair e entrar de novo, a sessão em cache é atualizada antes de navegar', async () => {
    mockApi({
      'POST /v1/auth/login': { body: { user: sampleUser } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    const { client } = renderWithProviders(<LoginForm />, (c) =>
      c.setQueryData(ME_QUERY_KEY, null),
    );
    await fillCredentials();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(client.getQueryData(ME_QUERY_KEY)).toMatchObject({ user: { id: 'u1' } });
  });

  it('volta para a página pedida (?next=) se for interna', async () => {
    router.params = new URLSearchParams('next=/clients');
    mockApi({
      'POST /v1/auth/login': { body: { user: sampleUser } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/clients'));
  });

  it('H01: credenciais inválidas mostram a mensagem genérica', async () => {
    mockApi({
      'POST /v1/auth/login': {
        status: 401,
        body: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' },
      },
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos.');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('valida campos vazios sem chamar a API', async () => {
    const fetchMock = mockApi({});
    renderWithProviders(<LoginForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('avisa quando a sessão expirou', () => {
    router.params = new URLSearchParams('expired=1');
    renderWithProviders(<LoginForm />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sua sessão expirou');
  });

  it('H04: MFA ativo pede o código e conclui o login', async () => {
    const fetchMock = mockApi({
      'POST /v1/auth/login': { body: { mfaRequired: true } },
      'POST /v1/auth/mfa/verify': { body: { user: sampleUser } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    const code = await screen.findByLabelText('Código do aplicativo');
    await userEvent.type(code, '12');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar e acessar' }));
    expect(await screen.findByText('O código tem 6 números.')).toBeInTheDocument();

    await userEvent.clear(code);
    await userEvent.type(code, '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar e acessar' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(lastBody(fetchMock, 'POST /v1/auth/mfa/verify')).toEqual({ code: '123456' });
  });

  it('H04: aceita código de recuperação', async () => {
    const fetchMock = mockApi({
      'POST /v1/auth/login': { body: { mfaRequired: true } },
      'POST /v1/auth/mfa/verify': { body: { user: sampleUser } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Usar um código de recuperação' }),
    );
    await userEvent.type(screen.getByLabelText('Código de recuperação'), 'abcd-efgh-jkmn');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar e acessar' }));
    await waitFor(() =>
      expect(lastBody(fetchMock, 'POST /v1/auth/mfa/verify')).toEqual({
        recoveryCode: 'abcd-efgh-jkmn',
      }),
    );
  });

  it('H04: código errado mostra erro; 5 erros voltam para e-mail e senha', async () => {
    mockApi({
      'POST /v1/auth/login': { body: { mfaRequired: true } },
      'POST /v1/auth/mfa/verify': [
        { status: 401, body: { code: 'MFA_INVALID', message: 'Código inválido.' } },
        {
          status: 401,
          body: { code: 'MFA_ATTEMPTS_EXCEEDED', message: 'Muitos códigos inválidos.' },
        },
      ],
    });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    const code = await screen.findByLabelText('Código do aplicativo');
    await userEvent.type(code, '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar e acessar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido.');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar e acessar' }));
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Muitos códigos inválidos.');
  });

  it('volta da etapa de MFA', async () => {
    mockApi({ 'POST /v1/auth/login': { body: { mfaRequired: true } } });
    renderWithProviders(<LoginForm />);
    await fillCredentials();
    await userEvent.click(await screen.findByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });
});
