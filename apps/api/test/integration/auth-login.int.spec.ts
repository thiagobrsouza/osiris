import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import { CSRF_COOKIE, SESSION_COOKIE } from '../../src/common/auth/cookies';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { TEST_PASSWORD, cookieValue, createUser, login } from '../helpers/factories';

const LOGIN = '/api/v1/auth/login';
const ME = '/api/v1/auth/me';
const LOGOUT = '/api/v1/auth/logout';

describe('H01: login com e-mail e senha', () => {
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

  const http = () => request(app.getHttpServer());

  it('H01: credenciais corretas criam a sessão (cookie httpOnly) e devolvem o usuário', async () => {
    const user = await createUser(prisma, { role: 'ANALYST', email: 'Ana@Teste.test' });
    const response = await http()
      .post(LOGIN)
      .send({ email: ' ana@teste.TEST ', password: TEST_PASSWORD })
      .expect(200);

    expect(response.body.user).toMatchObject({ id: user.id, role: 'ANALYST', name: user.name });
    expect(response.body.user.passwordHash).toBeUndefined();
    const cookies = response.headers['set-cookie'] as unknown as string[];
    const session = cookies.find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(cookies.find((c) => c.startsWith(`${CSRF_COOKIE}=`))).not.toMatch(/HttpOnly/i);

    const stored = await prisma.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored.tokenHash).not.toBe(cookieValue(cookies, SESSION_COOKIE)); // só o hash no banco
    expect(await prisma.auditLog.count({ where: { action: 'auth.login', actorId: user.id } })).toBe(
      1,
    );
  });

  it('H01: e-mail ou senha errados recebem a mesma mensagem genérica', async () => {
    await createUser(prisma, { email: 'existe@teste.test' });
    const wrongPassword = await http()
      .post(LOGIN)
      .send({ email: 'existe@teste.test', password: 'errada-123456' })
      .expect(401);
    const unknown = await http()
      .post(LOGIN)
      .send({ email: 'nao-existe@teste.test', password: 'errada-123456' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknown.body);
    expect(unknown.body).toEqual({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'E-mail ou senha inválidos.',
    });
  });

  it('H01: valida o corpo (400 com campos)', async () => {
    const response = await http().post(LOGIN).send({ email: '' }).expect(400);
    expect(response.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'email',
      'password',
    ]);
  });

  it('H01: 5 falhas seguidas bloqueiam por 15 min e a tentativa é auditada', async () => {
    const user = await createUser(prisma, { email: 'bloqueio@teste.test' });
    for (let i = 0; i < 5; i += 1) {
      await http()
        .post(LOGIN)
        .send({ email: 'bloqueio@teste.test', password: 'senha-errada-x' })
        .expect(401);
    }
    const blocked = await http()
      .post(LOGIN)
      .send({ email: 'bloqueio@teste.test', password: TEST_PASSWORD })
      .expect(429);
    expect(blocked.body.code).toBe('ACCOUNT_LOCKED');

    const locked = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const minutes = (locked.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
    expect(
      await prisma.auditLog.count({ where: { actorId: user.id, action: 'auth.account_locked' } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { actorId: user.id, action: 'auth.login_blocked' } }),
    ).toBe(1);

    // Passado o bloqueio, entra normalmente e o contador zera.
    await prisma.user.update({
      where: { id: user.id },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });
    await http()
      .post(LOGIN)
      .send({ email: 'bloqueio@teste.test', password: TEST_PASSWORD })
      .expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).failedLogins).toBe(0);
  });

  it('H01: falhas não seguidas não bloqueiam (acerto zera o contador)', async () => {
    await createUser(prisma, { email: 'zera@teste.test' });
    for (let i = 0; i < 4; i += 1) {
      await http()
        .post(LOGIN)
        .send({ email: 'zera@teste.test', password: 'senha-errada-x' })
        .expect(401);
    }
    await http()
      .post(LOGIN)
      .send({ email: 'zera@teste.test', password: TEST_PASSWORD })
      .expect(200);
    await http()
      .post(LOGIN)
      .send({ email: 'zera@teste.test', password: 'senha-errada-x' })
      .expect(401);
    await http()
      .post(LOGIN)
      .send({ email: 'zera@teste.test', password: TEST_PASSWORD })
      .expect(200);
  });

  it.each(['PENDING', 'INACTIVE', 'ARCHIVED', 'ANONYMIZED'] as const)(
    'H01: usuário %s não entra e vê a mensagem genérica',
    async (status) => {
      await createUser(prisma, { email: `s-${status}@teste.test`, status });
      const response = await http()
        .post(LOGIN)
        .send({ email: `s-${status}@teste.test`, password: TEST_PASSWORD })
        .expect(401);
      expect(response.body.message).toBe('E-mail ou senha inválidos.');
    },
  );

  it('H01: sessão sem uso além do tempo configurado leva ao login', async () => {
    const user = await createUser(prisma);
    const { agent } = await login(app, user.email!);
    await agent.get(ME).expect(200);
    await prisma.session.updateMany({
      where: { userId: user.id },
      data: { lastSeenAt: new Date(Date.now() - 8 * 60 * 60 * 1000 - 1000) },
    });
    const response = await agent.get(ME).expect(401);
    expect(response.body.code).toBe('SESSION_EXPIRED');
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('H01: respeita o tempo de sessão configurado pelo admin', async () => {
    await prisma.setting.update({
      where: { key: 'security' },
      data: { value: { sessionIdleMinutes: 30 } },
    });
    const user = await createUser(prisma);
    const { agent } = await login(app, user.email!);
    await prisma.session.updateMany({
      where: { userId: user.id },
      data: { lastSeenAt: new Date(Date.now() - 31 * 60 * 1000) },
    });
    await agent.get(ME).expect(401);
  });

  it('H01: sessão além do limite absoluto expira', async () => {
    const user = await createUser(prisma);
    const { agent } = await login(app, user.email!);
    await prisma.session.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await agent.get(ME).expect(401);
  });

  it('H01: "Sair" revoga a sessão no servidor', async () => {
    const user = await createUser(prisma);
    const { agent, csrf } = await login(app, user.email!);
    await agent.post(LOGOUT).set('X-CSRF-Token', csrf).expect(204);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    await agent.get(ME).expect(401);
    expect(
      await prisma.auditLog.count({ where: { action: 'auth.logout', actorId: user.id } }),
    ).toBe(1);
  });

  it('CSRF: escrita sem o cabeçalho correto é recusada', async () => {
    const user = await createUser(prisma);
    const { agent } = await login(app, user.email!);
    const missing = await agent.post(LOGOUT).expect(403);
    expect(missing.body.code).toBe('CSRF_INVALID');
    await agent.post(LOGOUT).set('X-CSRF-Token', 'falso').expect(403);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1);
  });

  it('rotas protegidas exigem sessão; rotas públicas não', async () => {
    const response = await http().get(ME).expect(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    await http().get(ME).set('Cookie', `${SESSION_COOKIE}=token-inventado`).expect(401);
    await http().get('/api/v1/hello').expect(200);
    await http().get('/health').expect(200);
  });

  it('usuário inativado perde as sessões abertas', async () => {
    const user = await createUser(prisma);
    const { agent } = await login(app, user.email!);
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
    await agent.get(ME).expect(401);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('MFA ativo: senha certa deixa a sessão aguardando o código', async () => {
    const user = await createUser(prisma, { extra: { mfaEnabled: true } });
    const { agent, body } = await login(app, user.email!);
    expect(body).toEqual({ mfaRequired: true });
    const response = await agent.get(ME).expect(401);
    expect(response.body.code).toBe('MFA_REQUIRED');
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).lastLoginAt,
    ).toBeNull();
  });

  it('MFA obrigatório e não configurado: só perfil e configuração do MFA', async () => {
    const user = await createUser(prisma, { extra: { mfaRequired: true } });
    const { agent } = await login(app, user.email!);
    const me = await agent.get(ME).expect(200);
    expect(me.body.user).toMatchObject({ mfaRequired: true, mfaEnabled: false });
    expect(me.body.permissions).toContain('tickets:manage');
  });
});

describe('limite de requisições em /auth', () => {
  let app: INestApplication;
  const previous = process.env.AUTH_RATE_LIMIT_PER_MINUTE;

  beforeAll(async () => {
    process.env.AUTH_RATE_LIMIT_PER_MINUTE = '3';
    app = await createTestApp();
  });
  afterEach(() => undefined);
  afterAll(async () => {
    process.env.AUTH_RATE_LIMIT_PER_MINUTE = previous;
    await app.close();
  });

  it('responde 429 depois do limite por IP', async () => {
    const http = () =>
      request(app.getHttpServer())
        .post(LOGIN)
        .send({ email: 'x@teste.test', password: 'qualquer-coisa' });
    for (let i = 0; i < 3; i += 1) await http().expect(401);
    const response = await http().expect(429);
    expect(response.body.code).toBe('TOO_MANY_REQUESTS');
  });
});
