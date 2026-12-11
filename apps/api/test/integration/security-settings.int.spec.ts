import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createUser, login, loginAs, TEST_PASSWORD } from '../helpers/factories';

describe('H20: configurações de segurança', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });
  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('só admin lê e altera; valida a política (senha mínima ≥ 12)', async () => {
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    await manager.get('/api/v1/settings/security').expect(403);
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    expect((await agent.get('/api/v1/settings/security').expect(200)).body).toEqual({
      passwordMinLength: 12,
      sessionIdleMinutes: 480,
      maxLoginAttempts: 5,
      lockMinutes: 15,
    });
    const bad = await agent
      .put('/api/v1/settings/security')
      .send({ passwordMinLength: 8, sessionIdleMinutes: 2, maxLoginAttempts: 50, lockMinutes: 0 })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'lockMinutes',
      'maxLoginAttempts',
      'passwordMinLength',
      'sessionIdleMinutes',
    ]);
    const next = {
      passwordMinLength: 16,
      sessionIdleMinutes: 60,
      maxLoginAttempts: 3,
      lockMinutes: 30,
    };
    expect((await agent.put('/api/v1/settings/security').send(next).expect(200)).body).toEqual(
      next,
    );
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'settings.security.updated' },
    });
    expect(audit.summary).toBe(
      'Segurança: senha mínima 12 → 16, sessão 480 → 60, tentativas 5 → 3, bloqueio 15 → 30',
    );
  });

  it('a política vale na hora: bloqueio após N tentativas e senha mínima nova', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    await agent
      .put('/api/v1/settings/security')
      .send({ passwordMinLength: 16, sessionIdleMinutes: 60, maxLoginAttempts: 3, lockMinutes: 30 })
      .expect(200);

    const user = await createUser(prisma, { email: 'ana@osiris.test' });
    const attempt = (password: string) =>
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'ana@osiris.test', password });
    for (let i = 0; i < 3; i += 1) await attempt('senha-errada-123').expect(401);
    const locked = await attempt(TEST_PASSWORD).expect(429);
    expect(locked.body.message).toContain('Aguarde 30 minutos');

    await prisma.user.update({
      where: { id: user.id },
      data: { lockedUntil: null, failedLogins: 0 },
    });
    const session = await login(app, 'ana@osiris.test');
    const change = (newPassword: string) =>
      session.agent
        .post('/api/v1/me/password')
        .set('X-CSRF-Token', session.csrf)
        .send({ currentPassword: TEST_PASSWORD, newPassword });
    const short = await change('quinze-letras-x').expect(422);
    expect(short.body.code).toBe('PASSWORD_POLICY');
    await change('dezesseis-letras').expect(204);
  });
});
