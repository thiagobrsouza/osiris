import type { INestApplication } from '@nestjs/common';
import { generate } from 'otplib';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import {
  TEST_PASSWORD,
  createClient,
  createUser,
  login,
  type LoggedAgent,
} from '../helpers/factories';

const ME = '/api/v1/auth/me';
const VERIFY = '/api/v1/auth/mfa/verify';

/** Código do passo de tempo seguinte (o atual pode já ter sido usado: anti-reuso). */
const nextCode = (secret: string, offsetSteps = 1) =>
  generate({ secret, epoch: Math.floor(Date.now() / 1000) + 30 * offsetSteps });

describe('H04: MFA (TOTP)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await seed(prisma, { sampleData: false });
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  /** Ativa o MFA pelo fluxo real e devolve o segredo e os códigos de recuperação. */
  async function enableMfa(session: LoggedAgent) {
    const setup = await session.agent
      .post('/api/v1/me/mfa/setup')
      .set('X-CSRF-Token', session.csrf)
      .expect(200);
    const secret = setup.body.secret as string;
    const enabled = await session.agent
      .post('/api/v1/me/mfa/enable')
      .set('X-CSRF-Token', session.csrf)
      .send({ code: await generate({ secret }) })
      .expect(200);
    return { secret, recoveryCodes: enabled.body.recoveryCodes as string[], setup: setup.body };
  }

  it('H04: ativa com QR code, código válido e recebe 10 códigos de recuperação', async () => {
    const user = await createUser(prisma, { role: 'ANALYST' });
    const session = await login(app, user.email!);

    const setup = await session.agent
      .post('/api/v1/me/mfa/setup')
      .set('X-CSRF-Token', session.csrf)
      .expect(200);
    expect(setup.body.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setup.body.otpauthUrl).toContain('otpauth://totp/');
    const wrong = await session.agent
      .post('/api/v1/me/mfa/enable')
      .set('X-CSRF-Token', session.csrf)
      .send({ code: '000000' });
    expect(wrong.status).toBe(422);

    const enabled = await session.agent
      .post('/api/v1/me/mfa/enable')
      .set('X-CSRF-Token', session.csrf)
      .send({ code: await generate({ secret: setup.body.secret }) })
      .expect(200);
    expect(enabled.body.recoveryCodes).toHaveLength(10);
    expect(new Set(enabled.body.recoveryCodes).size).toBe(10);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.mfaEnabled).toBe(true);
    expect(Buffer.from(stored.mfaSecretEnc!).toString('utf8')).not.toContain(setup.body.secret);
    expect(await prisma.mfaRecoveryCode.count({ where: { userId: user.id } })).toBe(10);
    expect(
      await prisma.auditLog.count({ where: { action: 'mfa.enabled', actorId: user.id } }),
    ).toBe(1);
  });

  it('H04: com MFA ativo, o login exige o código de 6 dígitos', async () => {
    const user = await createUser(prisma);
    const { secret } = await enableMfa(await login(app, user.email!));

    const second = await login(app, user.email!);
    expect(second.body).toEqual({ mfaRequired: true });
    await second.agent.get(ME).expect(401);
    const verified = await second.agent
      .post(VERIFY)
      .set('X-CSRF-Token', second.csrf)
      .send({ code: await nextCode(secret) })
      .expect(200);
    expect(verified.body.user.id).toBe(user.id);
    await second.agent.get(ME).expect(200);
    expect(
      await prisma.auditLog.count({
        where: { action: 'auth.login', actorId: user.id, summary: { equals: { mfa: 'totp' } } },
      }),
    ).toBe(1);
  });

  it('anti-reuso: o mesmo código não serve duas vezes', async () => {
    const user = await createUser(prisma);
    const { secret } = await enableMfa(await login(app, user.email!));
    const code = await nextCode(secret);
    const first = await login(app, user.email!);
    await first.agent.post(VERIFY).set('X-CSRF-Token', first.csrf).send({ code }).expect(200);
    const second = await login(app, user.email!);
    await second.agent.post(VERIFY).set('X-CSRF-Token', second.csrf).send({ code }).expect(401);
  });

  it('H04: código de recuperação funciona uma vez; já usado é recusado', async () => {
    const user = await createUser(prisma);
    const { recoveryCodes } = await enableMfa(await login(app, user.email!));
    const first = await login(app, user.email!);
    await first.agent
      .post(VERIFY)
      .set('X-CSRF-Token', first.csrf)
      .send({ recoveryCode: recoveryCodes[0]!.toUpperCase() })
      .expect(200);
    const second = await login(app, user.email!);
    const reused = await second.agent
      .post(VERIFY)
      .set('X-CSRF-Token', second.csrf)
      .send({ recoveryCode: recoveryCodes[0] })
      .expect(401);
    expect(reused.body.code).toBe('MFA_INVALID');
  });

  it('H04: 5 códigos errados cancelam a tentativa e são auditados', async () => {
    const user = await createUser(prisma);
    await enableMfa(await login(app, user.email!));
    const attempt = await login(app, user.email!);
    for (let i = 0; i < 4; i += 1) {
      await attempt.agent
        .post(VERIFY)
        .set('X-CSRF-Token', attempt.csrf)
        .send({ code: '000000' })
        .expect(401);
    }
    const last = await attempt.agent
      .post(VERIFY)
      .set('X-CSRF-Token', attempt.csrf)
      .send({ code: '000000' })
      .expect(401);
    expect(last.body.code).toBe('MFA_ATTEMPTS_EXCEEDED');
    await attempt.agent
      .post(VERIFY)
      .set('X-CSRF-Token', attempt.csrf)
      .send({ code: '000000' })
      .expect(401);
    expect(await prisma.session.count({ where: { userId: user.id, mfaPending: true } })).toBe(0);
    expect(
      await prisma.auditLog.count({ where: { action: 'auth.mfa_locked', actorId: user.id } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'auth.mfa_failed', actorId: user.id } }),
    ).toBe(4);
  });

  it('H04: desativar exige senha atual e código válido', async () => {
    const user = await createUser(prisma);
    const session = await login(app, user.email!);
    const { secret } = await enableMfa(session);
    const disable = (body: object) =>
      session.agent.post('/api/v1/me/mfa/disable').set('X-CSRF-Token', session.csrf).send(body);

    await disable({ password: 'senha-errada-qualquer', code: await nextCode(secret) }).expect(422);
    await disable({ password: TEST_PASSWORD, code: '000000' }).expect(422);
    await disable({ password: TEST_PASSWORD, code: await nextCode(secret) }).expect(204);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored).toMatchObject({ mfaEnabled: false, mfaSecretEnc: null });
    expect(await prisma.mfaRecoveryCode.count({ where: { userId: user.id } })).toBe(0);
    expect((await login(app, user.email!)).body).toHaveProperty('user');
  });

  it('H04: MFA obrigatório força a configuração no primeiro acesso', async () => {
    const user = await createUser(prisma, { extra: { mfaRequired: true } });
    const session = await login(app, user.email!);
    const blocked = await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ name: 'Novo nome' })
      .expect(403);
    expect(blocked.body.code).toBe('MFA_SETUP_REQUIRED');

    const { secret } = await enableMfa(session);
    await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ name: 'Novo nome' })
      .expect(200);
    const disable = await session.agent
      .post('/api/v1/me/mfa/disable')
      .set('X-CSRF-Token', session.csrf)
      .send({ password: TEST_PASSWORD, code: await nextCode(secret) })
      .expect(422);
    expect(disable.body.code).toBe('MFA_REQUIRED_BY_ADMIN');
  });

  it('H04: admin redefine o MFA (auditado, sessões encerradas); gerente não pode', async () => {
    const target = await createUser(prisma);
    const targetSession = await login(app, target.email!);
    await enableMfa(targetSession);

    const manager = await createUser(prisma, { role: 'MANAGER' });
    const asManager = await login(app, manager.email!);
    await asManager.agent
      .post(`/api/v1/users/${target.id}/mfa/reset`)
      .set('X-CSRF-Token', asManager.csrf)
      .expect(403);

    const admin = await createUser(prisma, { role: 'ADMIN' });
    const asAdmin = await login(app, admin.email!);
    await asAdmin.agent
      .post(`/api/v1/users/${target.id}/mfa/reset`)
      .set('X-CSRF-Token', asAdmin.csrf)
      .expect(204);

    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).mfaEnabled).toBe(
      false,
    );
    await targetSession.agent.get(ME).expect(401);
    expect(
      await prisma.auditLog.count({
        where: { action: 'mfa.reset', actorId: admin.id, entityId: target.id },
      }),
    ).toBe(1);

    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    await asAdmin.agent
      .post(`/api/v1/users/${requester.id}/mfa/reset`)
      .set('X-CSRF-Token', asAdmin.csrf)
      .expect(404);
  });

  it('H04: requisitantes não têm MFA', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const session = await login(app, requester.email!);
    await session.agent.post('/api/v1/me/mfa/setup').set('X-CSRF-Token', session.csrf).expect(403);
  });

  it('verificar sem etapa pendente ou sem código', async () => {
    const user = await createUser(prisma);
    const session = await login(app, user.email!);
    await session.agent.post(VERIFY).set('X-CSRF-Token', session.csrf).send({}).expect(400);
    const notPending = await session.agent
      .post(VERIFY)
      .set('X-CSRF-Token', session.csrf)
      .send({ code: '123456' })
      .expect(422);
    expect(notPending.body.code).toBe('MFA_NOT_PENDING');
    await request(app.getHttpServer()).post(VERIFY).send({ code: '123456' }).expect(401);
  });

  it('não reconfigura com MFA já ativo e exige o QR antes de ativar', async () => {
    const user = await createUser(prisma);
    const session = await login(app, user.email!);
    await session.agent
      .post('/api/v1/me/mfa/enable')
      .set('X-CSRF-Token', session.csrf)
      .send({ code: '123456' })
      .expect(422);
    await enableMfa(session);
    await session.agent.post('/api/v1/me/mfa/setup').set('X-CSRF-Token', session.csrf).expect(422);
    await session.agent
      .post('/api/v1/me/mfa/enable')
      .set('X-CSRF-Token', session.csrf)
      .send({ code: '123456' })
      .expect(422);
  });
});

describe('Meu perfil', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await seed(prisma, { sampleData: false });
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('atualiza nome e telefone e valida os campos', async () => {
    const user = await createUser(prisma);
    const session = await login(app, user.email!);
    const updated = await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ name: 'Nome Novo', phone: '(11) 98888-7777' })
      .expect(200);
    expect(updated.body.user.name).toBe('Nome Novo');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).phone).toBe(
      '(11) 98888-7777',
    );
    await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ phone: 'abc' })
      .expect(400);
    await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ role: 'ADMIN' })
      .expect(400);
    await session.agent
      .patch('/api/v1/me')
      .set('X-CSRF-Token', session.csrf)
      .send({ phone: '' })
      .expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).phone).toBeNull();
  });

  it('troca a senha com a senha atual e encerra as outras sessões', async () => {
    const user = await createUser(prisma);
    const current = await login(app, user.email!);
    const other = await login(app, user.email!);
    const change = (body: object) =>
      current.agent.post('/api/v1/me/password').set('X-CSRF-Token', current.csrf).send(body);

    const wrong = await change({
      currentPassword: 'errada-1234567',
      newPassword: 'nova-senha-muito-boa',
    }).expect(422);
    expect(wrong.body.code).toBe('CURRENT_PASSWORD_INVALID');
    await change({ currentPassword: TEST_PASSWORD, newPassword: 'curta' }).expect(422);
    await change({ currentPassword: TEST_PASSWORD, newPassword: 'nova-senha-muito-boa' }).expect(
      204,
    );

    await current.agent.get(ME).expect(200);
    await other.agent.get(ME).expect(401);
    await login(app, user.email!, 'nova-senha-muito-boa');
  });
});
