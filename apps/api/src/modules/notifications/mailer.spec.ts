import { describe, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import type { MailSettingsService } from '../settings/mail-settings.service';
import { TEST_ENV } from '../../../test/helpers/test-env';
import { MemoryMailer, SmtpMailer } from './mailer';
import { escapeHtml, inviteEmail, passwordResetEmail } from './templates';

describe('modelos de e-mail', () => {
  it('H03: convite com link, validade e nome escapado', () => {
    const email = inviteEmail({
      name: 'Ana <script>',
      link: 'https://osiris.test/activate?token=abc&x=1',
      expiresHours: 72,
    });
    expect(email.subject).toBe('Seu acesso ao Osiris');
    expect(email.text).toContain('https://osiris.test/activate?token=abc&x=1');
    expect(email.text).toContain('72 horas');
    expect(email.html).toContain('Ana &lt;script&gt;');
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('token=abc&amp;x=1');
  });

  it('H02: código de recuperação com validade', () => {
    const email = passwordResetEmail({ name: 'Ana', code: '012345', minutes: 15 });
    expect(email.subject).toContain('012345');
    expect(email.text).toContain('15 minutos');
    expect(email.html).toContain('012345');
  });

  it('escapa caracteres especiais', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('adapters de e-mail', () => {
  it('memória guarda e encontra a última mensagem por destinatário', async () => {
    const mailer = new MemoryMailer();
    await mailer.send({ to: 'a@x.test', subject: '1', text: '', html: '' });
    await mailer.send({ to: 'a@x.test', subject: '2', text: '', html: '' });
    expect(mailer.lastTo('a@x.test')?.subject).toBe('2');
    expect(mailer.lastTo('b@x.test')).toBeUndefined();
    mailer.clear();
    expect(mailer.sent).toHaveLength(0);
  });

  it('SMTP usa o remetente da configuração vigente e recria o transporte quando ela muda', async () => {
    const env = {
      source: 'env' as const,
      host: 'localhost',
      port: 1025,
      security: 'NONE' as const,
      user: '',
      password: '',
      from: TEST_ENV.SMTP_FROM,
    };
    const custom = { ...env, source: 'custom' as const, from: '"Suporte" <suporte@x.test>' };
    const resolveSmtp = vi
      .fn()
      .mockResolvedValueOnce(env)
      .mockResolvedValueOnce(env)
      .mockResolvedValue(custom);
    const sendMail = vi.fn().mockResolvedValue({});
    const createTransport = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail,
      close: vi.fn(),
    } as unknown as ReturnType<typeof nodemailer.createTransport>);
    const mailer = new SmtpMailer({ resolveSmtp } as unknown as MailSettingsService);
    await mailer.send({ to: 'a@x.test', subject: 'Oi', text: 't', html: 'h' });
    await mailer.send({ to: 'a@x.test', subject: 'Oi', text: 't', html: 'h' });
    await mailer.send({ to: 'a@x.test', subject: 'Oi', text: 't', html: 'h' });
    expect(createTransport).toHaveBeenCalledTimes(2);
    expect(sendMail.mock.calls.map(([m]) => (m as { from: string }).from)).toEqual([
      TEST_ENV.SMTP_FROM,
      TEST_ENV.SMTP_FROM,
      '"Suporte" <suporte@x.test>',
    ]);
    createTransport.mockRestore();
  });
});
