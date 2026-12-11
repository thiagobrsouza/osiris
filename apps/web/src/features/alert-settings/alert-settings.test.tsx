import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { AlertSettingsPage } from './alert-settings-page';
import type { AlertSettings, MailSettings } from './types';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/email',
  useRouter: () => ({ replace: vi.fn() }),
}));

const MAIL: MailSettings = {
  smtp: {
    enabled: true,
    host: 'smtp.empresa.test',
    port: 587,
    security: 'STARTTLS',
    user: 'ti@empresa.test',
    fromName: 'Suporte',
    hasPassword: true,
  },
  imap: null,
  active: { smtp: 'custom', imap: 'disabled' },
};
const ALERTS: AlertSettings = {
  licenses: { first: 30, final: 7 },
  assets: { first: 30, final: 7 },
  recipients: { managers: true, analysts: true, admins: false, extraEmails: [] },
};
const asManager =
  (permissions = ['settings:system']) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: { ...sampleUser, role: 'MANAGER' }, permissions });
const base = () => ({
  'GET /v1/settings/mail': { body: MAIL },
  'GET /v1/settings/alerts': { body: ALERTS },
});

describe('H20: Definições de alerta', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('SMTP: senha guardada não aparece; testar mostra o erro do servidor; salvar sem senha mantém a guardada', async () => {
    const fetchMock = mockApi({
      ...base(),
      'POST /v1/settings/mail/smtp/test': {
        body: { ok: false, message: '535 5.7.8 credenciais •••• recusadas' },
      },
      'PUT /v1/settings/mail/smtp': (body) => ({
        body: { ...MAIL, smtp: { ...MAIL.smtp, ...(body as object), hasPassword: true } },
      }),
    });
    renderWithProviders(<AlertSettingsPage />, asManager());
    const smtp = (await screen.findAllByRole('textbox', { name: /Host/ }))[0];
    expect(smtp).toHaveValue('smtp.empresa.test');
    expect(screen.getAllByLabelText(/Senha ou chave/)[0]).toHaveValue('');
    expect(screen.getByText('Senha guardada. Deixe em branco para manter.')).toBeInTheDocument();
    expect(screen.getByText(/Recebimento desativado/)).toBeInTheDocument();

    const [testSmtp] = screen.getAllByRole('button', { name: 'Testar conexão' });
    await userEvent.click(testSmtp!);
    expect(await screen.findByRole('status')).toHaveTextContent(
      '535 5.7.8 credenciais •••• recusadas',
    );
    expect(lastBody(fetchMock, 'POST /v1/settings/mail/smtp/test')).not.toHaveProperty('password');

    const fromName = screen.getByLabelText(/Nome de exibição/);
    await userEvent.clear(fromName);
    await userEvent.type(fromName, 'Central de TI');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar SMTP' }));
    expect(await screen.findByText('SMTP salvo')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PUT /v1/settings/mail/smtp')).toEqual({
      enabled: true,
      host: 'smtp.empresa.test',
      port: 587,
      security: 'STARTTLS',
      user: 'ti@empresa.test',
      fromName: 'Central de TI',
    });
  });

  it('prazos: reforço precisa ser menor que o primeiro aviso; salva destinatários e e-mails extras', async () => {
    const fetchMock = mockApi({ ...base(), 'PUT /v1/settings/alerts': (body) => ({ body }) });
    renderWithProviders(<AlertSettingsPage />, asManager());
    const assets = await screen.findByRole('region', { name: 'Garantia de ativos' });
    const final = within(assets).getByLabelText(/Reforço final/);
    await userEvent.clear(final);
    await userEvent.type(final, '30');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prazos' }));
    expect(
      await screen.findByText(
        'O reforço final precisa ser mais perto do vencimento que o primeiro aviso.',
      ),
    ).toBeInTheDocument();

    await userEvent.clear(final);
    await userEvent.type(final, '10');
    await userEvent.click(screen.getByLabelText('Analistas associados ao cliente'));
    await userEvent.type(
      screen.getByLabelText(/Outros e-mails/),
      'ti@empresa.test\ndiretoria@empresa.test',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prazos' }));
    expect(await screen.findByText('Prazos salvos')).toBeInTheDocument();
    expect(lastBody(fetchMock, 'PUT /v1/settings/alerts')).toEqual({
      licenses: { first: 30, final: 7 },
      assets: { first: 30, final: 10 },
      recipients: {
        managers: true,
        analysts: false,
        admins: false,
        extraEmails: ['ti@empresa.test', 'diretoria@empresa.test'],
      },
    });
  });

  it('sem permissão mostra acesso restrito', () => {
    mockApi({});
    renderWithProviders(<AlertSettingsPage />, asManager([]));
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
  });
});
