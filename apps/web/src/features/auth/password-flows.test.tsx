import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { ActivateForm } from './activate-form';
import { ForgotPasswordForm } from './forgot-password-form';

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: router.replace }) }));

describe('H02: recuperar senha', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pede o código e redefine na mesma tela', async () => {
    const fetchMock = mockApi({
      'POST /v1/auth/password/forgot': { status: 202, body: { message: 'ok' } },
      'POST /v1/auth/password/reset': { status: 204 },
    });
    renderWithProviders(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@osiris.test');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    expect(await screen.findByText(/Se ana@osiris.test estiver cadastrado/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Código de 6 dígitos'), '123456');
    await userEvent.type(screen.getByLabelText('Nova senha'), 'nova-senha-forte-1');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-forte-2');
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText('As senhas não conferem.')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Confirmar nova senha'));
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-forte-1');
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText('Senha redefinida')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/auth/password/reset')).toEqual({
      email: 'ana@osiris.test',
      code: '123456',
      newPassword: 'nova-senha-forte-1',
    });
  });

  it('código inválido e senha fora da política aparecem na tela', async () => {
    mockApi({
      'POST /v1/auth/password/forgot': { status: 202, body: {} },
      'POST /v1/auth/password/reset': [
        {
          status: 422,
          body: {
            code: 'RESET_CODE_INVALID',
            message: 'Código inválido ou expirado. Peça um novo código.',
          },
        },
        {
          status: 422,
          body: {
            code: 'PASSWORD_POLICY',
            message: 'Mínimo 16',
            fields: [{ field: 'newPassword', message: 'Mínimo 16' }],
          },
        },
      ],
    });
    renderWithProviders(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@osiris.test');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await userEvent.type(await screen.findByLabelText('Código de 6 dígitos'), '000000');
    await userEvent.type(screen.getByLabelText('Nova senha'), 'nova-senha-forte-1');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-forte-1');
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido ou expirado');
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText('Mínimo 16')).toBeInTheDocument();
  });

  it('pede outro código', async () => {
    const fetchMock = mockApi({ 'POST /v1/auth/password/forgot': { status: 202, body: {} } });
    renderWithProviders(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@osiris.test');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir outro código' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

describe('H03: ativar conta', () => {
  beforeEach(() => router.replace.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it('sem token ou com link inválido mostra a orientação', async () => {
    const { unmount } = renderWithProviders(<ActivateForm token={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Link inválido ou expirado');
    unmount();
    mockApi({ 'POST /v1/auth/invite/check': { body: { valid: false } } });
    renderWithProviders(<ActivateForm token="token-expirado-123" />);
    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument();
  });

  it('define a senha com o mínimo da política e entra', async () => {
    const fetchMock = mockApi({
      'POST /v1/auth/invite/check': {
        body: { valid: true, name: 'Beatriz', passwordMinLength: 14 },
      },
      'POST /v1/auth/invite/accept': { body: { user: { ...sampleUser, role: 'REQUESTER' } } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<ActivateForm token="token-valido-123" />);
    expect(await screen.findByText(/Olá, Beatriz/)).toBeInTheDocument();
    expect(screen.getByText('Use pelo menos 14 caracteres.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Nova senha'), 'curta-demais');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'curta-demais');
    await userEvent.click(screen.getByRole('button', { name: 'Ativar conta e entrar' }));
    expect(await screen.findAllByText('Use pelo menos 14 caracteres.')).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await userEvent.clear(screen.getByLabelText('Nova senha'));
    await userEvent.clear(screen.getByLabelText('Confirmar nova senha'));
    await userEvent.type(screen.getByLabelText('Nova senha'), 'uma-senha-bem-longa');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'uma-senha-bem-longa');
    await userEvent.click(screen.getByRole('button', { name: 'Ativar conta e entrar' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/portal'));
    expect(lastBody(fetchMock, 'POST /v1/auth/invite/accept')).toEqual({
      token: 'token-valido-123',
      password: 'uma-senha-bem-longa',
    });
  });

  it('erro da API ao ativar aparece no formulário', async () => {
    mockApi({
      'POST /v1/auth/invite/check': {
        body: { valid: true, name: 'Beatriz', passwordMinLength: 12 },
      },
      'POST /v1/auth/invite/accept': {
        status: 422,
        body: { code: 'INVITE_INVALID', message: 'Este link de convite expirou.' },
      },
    });
    renderWithProviders(<ActivateForm token="token-valido-123" />);
    await userEvent.type(await screen.findByLabelText('Nova senha'), 'uma-senha-bem-longa');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'uma-senha-bem-longa');
    await userEvent.click(screen.getByRole('button', { name: 'Ativar conta e entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Este link de convite expirou.');
  });

  it('falha ao conferir o link permite tentar de novo', async () => {
    mockApi({
      'POST /v1/auth/invite/check': [{ status: 500, body: {} }, { body: { valid: false } }],
    });
    renderWithProviders(<ActivateForm token="token-valido-123" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument();
  });
});
