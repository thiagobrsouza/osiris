import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, TEST_PASSWORD } from '../helpers/factories';

describe('H08: anonimização LGPD', () => {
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

  it('H08: remove nome, e-mail e telefone, revoga sessões e marca "Anonimizado"; auditoria sem os dados', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Beatriz Lima Souza',
      extra: { phone: '(11) 98888-7777' },
    });
    await prisma.userToken.create({
      data: {
        userId: requester.id,
        type: 'PASSWORD_RESET',
        tokenHash: 'x'.repeat(64),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const session = await login(app, requester.email!);
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });

    const res = await agent.post(`/api/v1/users/${requester.id}/anonymize`).expect(200);
    expect(res.body).toEqual({
      id: requester.id,
      name: `Titular anonimizado #${requester.id.slice(0, 8)}`,
      status: 'ANONYMIZED',
    });

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: requester.id } });
    expect(stored).toMatchObject({
      email: null,
      phone: null,
      passwordHash: null,
      status: 'ANONYMIZED',
      clientId: client.id,
      mfaEnabled: false,
    });
    expect(await prisma.userToken.count({ where: { userId: requester.id } })).toBe(0);
    await session.agent.get('/api/v1/auth/me').expect(401);
    await session.agent
      .post('/api/v1/auth/login')
      .send({ email: requester.email, password: TEST_PASSWORD })
      .expect(401);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'privacy.anonymized', entityId: requester.id },
    });
    const everything = JSON.stringify(await prisma.auditLog.findMany());
    expect(audit.summary).toEqual({ role: 'REQUESTER' });
    expect(everything).not.toContain('Beatriz');
    expect(everything).not.toContain(requester.email);
    expect(everything).not.toContain('98888');

    // O e-mail fica livre para um novo cadastro.
    await agent
      .post(`/api/v1/clients/${client.id}/requesters`)
      .send({ name: 'Nova Beatriz', email: requester.email, sendInvite: false })
      .expect(201);
    // Na lista, segue no cliente como inativo/anonimizado.
    const list = await agent
      .get(`/api/v1/clients/${client.id}/requesters?group=inactive`)
      .expect(200);
    expect(list.body.items).toEqual([
      expect.objectContaining({ id: requester.id, status: 'ANONYMIZED', email: null }),
    ]);
  });

  it('H08: irreversível (segunda vez 422); interno ativo exige inativar antes; não anonimiza a si mesmo', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const { user: admin, agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    await agent.post(`/api/v1/users/${requester.id}/anonymize`).expect(200);
    expect(
      (await agent.post(`/api/v1/users/${requester.id}/anonymize`).expect(422)).body.code,
    ).toBe('ALREADY_ANONYMIZED');

    const analyst = await createUser(prisma, {
      role: 'ANALYST',
      extra: { clients: { create: { clientId: client.id } } },
    });
    expect((await agent.post(`/api/v1/users/${analyst.id}/anonymize`).expect(422)).body.code).toBe(
      'USER_STILL_ACTIVE',
    );
    await prisma.user.update({ where: { id: analyst.id }, data: { status: 'INACTIVE' } });
    await agent.post(`/api/v1/users/${analyst.id}/anonymize`).expect(200);
    expect(await prisma.userClient.count({ where: { userId: analyst.id } })).toBe(0);

    expect((await agent.post(`/api/v1/users/${admin.id}/anonymize`).expect(422)).body.code).toBe(
      'SELF_ANONYMIZE',
    );
    await agent.post('/api/v1/users/0190a000-0000-7000-8000-000000000000/anonymize').expect(404);
  });

  it('H08: só admin (gerente, analista e requisitante recebem 403)', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    for (const options of [
      { role: 'MANAGER' },
      { role: 'ANALYST' },
      { role: 'REQUESTER', clientId: client.id },
    ] as const) {
      const { agent } = await loginAs(app, prisma, options);
      await agent.post(`/api/v1/users/${requester.id}/anonymize`).expect(403);
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: requester.id } })).status).toBe(
      'ACTIVE',
    );
  });
});
