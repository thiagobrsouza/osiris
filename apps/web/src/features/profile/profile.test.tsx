import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { formatSecret, MfaCard } from './mfa-card';
import { ChangePasswordForm, ProfileDataForm } from './profile-forms';
import { ProfilePage } from './profile-page';

vi.mock('next/navigation', () => ({ usePathname: () => '/profile' }));

describe('T4: meu perfil', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('salva nome e telefone', async () => {
    const fetchMock = mockApi({
      'PATCH /v1/me': { body: { user: sampleUser } },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    renderWithProviders(<ProfileDataForm user={sampleUser} />);
    expect(screen.getByText('mariana@osiris.test')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Nome completo/));
    await userEvent.type(screen.getByLabelText(/Nome completo/), 'Mariana Souza');
    await userEvent.type(screen.getByLabelText('Telefone'), '(11) 99999-0000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }));
    expect(await screen.findByText('Dados salvos')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PATCH /v1/me')).toEqual({
      name: 'Mariana Souza',
      phone: '(11) 99999-0000',
    });
  });

  it('valida telefone e mostra erro da API', async () => {
    mockApi({
      'PATCH /v1/me': {
        status: 400,
        body: {
          code: 'VALIDATION',
          message: 'Dados inválidos',
          fields: [{ field: 'name', message: 'Nome inválido' }],
        },
      },
    });
    renderWithProviders(<ProfileDataForm user={sampleUser} />);
    await userEvent.type(screen.getByLabelText('Telefone'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }));
    expect(await screen.findByText('Use só números, espaços e ( ) + -.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Telefone'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }));
    expect(await screen.findByText('Nome inválido')).toBeInTheDocument();
  });

  it('troca a senha e limpa o formulário; senha atual errada aparece', async () => {
    const fetchMock = mockApi({
      'POST /v1/me/password': [
        {
          status: 422,
          body: {
            code: 'INVALID_PASSWORD',
            message: 'Senha atual incorreta.',
            fields: [{ field: 'currentPassword', message: 'Senha atual incorreta.' }],
          },
        },
        { status: 204 },
      ],
    });
    renderWithProviders(<ChangePasswordForm />);
    await userEvent.type(screen.getByLabelText('Senha atual'), 'errada');
    await userEvent.type(screen.getByLabelText('Nova senha'), 'nova-senha-forte-1');
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-forte-1');
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }));
    expect(await screen.findByText('Senha atual incorreta.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }));
    expect(await screen.findByText('Senha atualizada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/me/password')).toEqual({
      currentPassword: 'errada',
      newPassword: 'nova-senha-forte-1',
    });
    expect(screen.getByLabelText('Senha atual')).toHaveValue('');
  });

  it('H04: ativa o MFA e mostra os códigos de recuperação', async () => {
    const fetchMock = mockApi({
      'POST /v1/me/mfa/setup': {
        body: {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://x',
          qrCodeDataUrl: 'data:image/png;base64,AA==',
        },
      },
      'POST /v1/me/mfa/enable': [
        { status: 422, body: { code: 'MFA_INVALID', message: 'Código inválido.' } },
        { body: { recoveryCodes: ['aaaa-bbbb-cccc', 'dddd-eeee-ffff'] } },
      ],
      'GET /v1/auth/me': { body: { user: { ...sampleUser, mfaEnabled: true }, permissions: [] } },
    });
    renderWithProviders(<MfaCard user={sampleUser} />);
    expect(screen.getByText('Desativado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ativar verificação' }));
    expect(
      await screen.findByAltText('QR code para configurar o aplicativo autenticador'),
    ).toBeInTheDocument();
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    const code = screen.getByLabelText(/Código de 6 dígitos/);
    await userEvent.type(code, '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar ativação' }));
    expect(await screen.findByText('Código inválido.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar ativação' }));
    expect(await screen.findByText('aaaa-bbbb-cccc')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/me/mfa/enable')).toEqual({ code: '123456' });
    await userEvent.click(screen.getByRole('button', { name: 'Já guardei os códigos' }));
    await waitFor(() => expect(screen.queryByText('aaaa-bbbb-cccc')).not.toBeInTheDocument());
  });

  it('H04: desativa com senha e código; obrigatório não pode desativar', async () => {
    const fetchMock = mockApi({
      'POST /v1/me/mfa/disable': { status: 204 },
      'GET /v1/auth/me': { body: { user: sampleUser, permissions: [] } },
    });
    const { unmount } = renderWithProviders(<MfaCard user={{ ...sampleUser, mfaEnabled: true }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Desativar verificação' }));
    await userEvent.type(screen.getByLabelText('Senha atual'), 'senha-atual-123');
    await userEvent.type(screen.getByLabelText('Código do aplicativo'), '654321');
    const buttons = screen.getAllByRole('button', { name: 'Desativar verificação' });
    await userEvent.click(buttons[buttons.length - 1]!);
    expect(await screen.findByText('Verificação em duas etapas desativada')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'POST /v1/me/mfa/disable')).toEqual({
      password: 'senha-atual-123',
      code: '654321',
    });
    unmount();

    renderWithProviders(<MfaCard user={{ ...sampleUser, mfaEnabled: true, mfaRequired: true }} />);
    expect(screen.getByText('Obrigatória pelo administrador')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desativar verificação' })).not.toBeInTheDocument();
  });

  it('H04: aviso quando o MFA é obrigatório e ainda não foi configurado', () => {
    renderWithProviders(<MfaCard user={{ ...sampleUser, mfaRequired: true }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'tornou a verificação em duas etapas obrigatória',
    );
  });

  it('página: requisitante não vê MFA nem abas de configurações', () => {
    const empty = renderWithProviders(<ProfilePage />, (c) =>
      c.setQueryDefaults(ME_QUERY_KEY, { enabled: false }),
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    empty.unmount();
    renderWithProviders(<ProfilePage />, (c) =>
      c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'REQUESTER' }, permissions: [] }),
    );
    expect(screen.getByRole('heading', { name: 'Meu perfil e segurança' })).toBeInTheDocument();
    expect(screen.queryByText('Verificação em duas etapas (TOTP)')).not.toBeInTheDocument();
  });

  it('página: interno vê MFA e escopo de clientes', () => {
    renderWithProviders(<ProfilePage />, (c) =>
      c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions: [] }),
    );
    expect(screen.getByText('Verificação em duas etapas (TOTP)')).toBeInTheDocument();
    expect(screen.getByText('Todos os clientes')).toBeInTheDocument();
  });

  it('agrupa a chave manual em blocos de 4', () => {
    expect(formatSecret('JBSWY3DPEHPK3PXP==')).toBe('JBSW Y3DP EHPK 3PXP');
  });
});
