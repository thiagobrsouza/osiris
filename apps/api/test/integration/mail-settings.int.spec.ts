import { createServer, type AddressInfo, type Server } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { MailSettingsService } from '../../src/modules/settings/mail-settings.service';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { loginAs } from '../helpers/factories';

const SECRET = 'Senha-Do-Smtp-123';

/** Servidor SMTP mínimo: aceita EHLO e recusa AUTH repetindo a senha (para provar que ela some). */
function fakeSmtp(): Promise<Server> {
  const server = createServer((socket) => {
    socket.write('220 fake ESMTP\r\n');
    socket.on('data', (data) => {
      const line = data.toString();
      if (/^EHLO/i.test(line)) socket.write('250-fake\r\n250 AUTH PLAIN LOGIN\r\n');
      else if (/^AUTH/i.test(line)) socket.write(`535 5.7.8 credenciais ${SECRET} recusadas\r\n`);
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    });
    socket.on('error', () => undefined);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

describe('H20: definições de alerta e e-mail', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let smtpServer: Server;
  let port: number;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    smtpServer = await fakeSmtp();
    port = (smtpServer.address() as AddressInfo).port;
  });
  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    smtpServer.close();
    await app.close();
    await prisma.$disconnect();
  });

  const smtp = (over: Record<string, unknown> = {}) => ({
    enabled: true,
    host: '127.0.0.1',
    port,
    security: 'NONE',
    user: 'chamados@empresa.test',
    fromName: 'Suporte TI',
    ...over,
  });

  it('gerente salva SMTP: senha cifrada, nunca devolvida, mantida quando não é redigitada; vira o envio do sistema', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const initial = (await agent.get('/api/v1/settings/mail').expect(200)).body;
    expect(initial).toEqual({ smtp: null, imap: null, active: { smtp: 'env', imap: 'disabled' } });

    const saved = (
      await agent
        .put('/api/v1/settings/mail/smtp')
        .send(smtp({ password: SECRET }))
        .expect(200)
    ).body;
    expect(saved.smtp).toEqual({ ...smtp(), hasPassword: true });
    expect(JSON.stringify(saved)).not.toContain(SECRET);
    const row = await prisma.setting.findUniqueOrThrow({ where: { key: 'mail.smtp' } });
    expect(Buffer.from(row.secretEnc!).toString('utf8')).not.toContain(SECRET);
    expect(JSON.stringify(row.value)).not.toContain(SECRET);

    await agent
      .put('/api/v1/settings/mail/smtp')
      .send(smtp({ fromName: 'Central' }))
      .expect(200);
    const resolved = await app.get(MailSettingsService).resolveSmtp();
    expect(resolved).toMatchObject({
      source: 'custom',
      password: SECRET,
      from: '"Central" <chamados@empresa.test>',
    });

    const audit = await prisma.auditLog.findMany({ where: { action: 'settings.smtp.updated' } });
    expect(audit).toHaveLength(2);
    expect(JSON.stringify(audit)).not.toContain(SECRET);

    await agent
      .put('/api/v1/settings/mail/smtp')
      .send(smtp({ enabled: false }))
      .expect(200);
    expect((await app.get(MailSettingsService).resolveSmtp()).source).toBe('env');
  });

  it('"Testar conexão": sucesso sem autenticação; erro do servidor volta sem a senha', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    const ok = (await agent.post('/api/v1/settings/mail/smtp/test').send(smtp()).expect(200)).body;
    expect(ok).toEqual({ ok: true, message: 'Conexão com o servidor SMTP bem-sucedida.' });

    const fail = (
      await agent
        .post('/api/v1/settings/mail/smtp/test')
        .send(smtp({ password: SECRET }))
        .expect(200)
    ).body;
    expect(fail.ok).toBe(false);
    expect(fail.message).toContain('535');
    expect(fail.message).not.toContain(SECRET);

    const closed = (
      await agent
        .post('/api/v1/settings/mail/smtp/test')
        .send(smtp({ port: 1 }))
        .expect(200)
    ).body;
    expect(closed.ok).toBe(false);

    const invalid = await agent
      .post('/api/v1/settings/mail/smtp/test')
      .send(smtp({ port: 0, user: 'nao-email' }))
      .expect(400);
    expect(invalid.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'port',
      'user',
    ]);
  });

  it('IMAP da tela liga o recebimento; analista não acessa (403)', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const saved = (
      await agent
        .put('/api/v1/settings/mail/imap')
        .send({
          enabled: true,
          host: 'imap.empresa.test',
          port: 993,
          secure: true,
          user: 'chamados',
          password: SECRET,
        })
        .expect(200)
    ).body;
    expect(saved.active.imap).toBe('custom');
    expect(saved.imap).toMatchObject({ host: 'imap.empresa.test', hasPassword: true });
    expect(JSON.stringify(saved)).not.toContain(SECRET);

    const { agent: analyst } = await loginAs(app, prisma, { role: 'ANALYST' });
    await analyst.get('/api/v1/settings/mail').expect(403);
    await analyst.get('/api/v1/settings/alerts').expect(403);
  });

  it('prazos de alerta: padrão 30/7; reforço precisa ser menor que o primeiro aviso; destinatários', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const defaults = (await agent.get('/api/v1/settings/alerts').expect(200)).body;
    expect(defaults).toEqual({
      licenses: { first: 30, final: 7 },
      assets: { first: 30, final: 7 },
      recipients: { managers: true, analysts: true, admins: false, extraEmails: [] },
    });
    const bad = await agent
      .put('/api/v1/settings/alerts')
      .send({ ...defaults, licenses: { first: 7, final: 7 }, assets: { first: 0, final: 1 } })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'assets.final',
      'assets.first',
      'licenses.final',
    ]);

    const next = {
      ...defaults,
      assets: { first: 60, final: 15 },
      recipients: { ...defaults.recipients, analysts: false, extraEmails: ['TI@Empresa.test'] },
    };
    const saved = (await agent.put('/api/v1/settings/alerts').send(next).expect(200)).body;
    expect(saved.recipients.extraEmails).toEqual(['ti@empresa.test']);
    expect((await agent.get('/api/v1/settings/alerts').expect(200)).body.assets).toEqual({
      first: 60,
      final: 15,
    });
  });
});
