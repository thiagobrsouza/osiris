import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { withJobLock } from '../../src/jobs/job-lock';
import { AuditRetentionJob } from '../../src/modules/audit/audit-retention.job';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs } from '../helpers/factories';

const DAY = 24 * 60 * 60 * 1000;

describe('H19: logs de atividade', () => {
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

  it('H19: ações relevantes geram registro com usuário, ação, entidade e IP, sem senha', async () => {
    const user = await createUser(prisma);
    await login(app, user.email!);
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'auth.login', actorId: user.id },
    });
    expect(entry).toMatchObject({ actorType: 'USER', entity: 'User', entityId: user.id });
    expect(entry.ip).toBeTruthy();
    const all = JSON.stringify(await prisma.auditLog.findMany());
    expect(all).not.toContain('senha-de-teste-segura');
    expect(all).not.toContain(user.email);
  });

  it('H19: admin filtra por usuário, ação, entidade e período', async () => {
    const admin = await createUser(prisma, { role: 'ADMIN', name: 'Admin Auditor' });
    const other = await createUser(prisma);
    await prisma.auditLog.createMany({
      data: [
        {
          actorId: other.id,
          actorType: 'USER',
          action: 'client.created',
          entity: 'Client',
          createdAt: new Date(Date.now() - 2 * DAY),
        },
        { actorId: other.id, actorType: 'USER', action: 'client.deleted', entity: 'Client' },
        { actorId: null, actorType: 'SYSTEM', action: 'ticket.auto_closed', entity: 'Ticket' },
      ],
    });
    const { agent } = await login(app, admin.email!);

    const byActor = await agent.get(`/api/v1/audit?actorId=${other.id}`).expect(200);
    expect(byActor.body.total).toBe(2);
    expect(byActor.body.items[0]).toMatchObject({
      action: 'client.deleted',
      actorName: other.name,
    });

    const byAction = await agent.get('/api/v1/audit?action=client.').expect(200);
    expect(byAction.body.total).toBe(2);
    const byEntity = await agent.get('/api/v1/audit?entity=Ticket').expect(200);
    expect(byEntity.body.items).toEqual([
      expect.objectContaining({ actorType: 'SYSTEM', actorName: null }),
    ]);

    const from = new Date(Date.now() - DAY).toISOString();
    const recent = await agent
      .get(`/api/v1/audit?entity=Client&from=${encodeURIComponent(from)}`)
      .expect(200);
    expect(recent.body.items.map((i: { action: string }) => i.action)).toEqual(['client.deleted']);
    const to = new Date(Date.now() - DAY).toISOString();
    const old = await agent
      .get(`/api/v1/audit?entity=Client&to=${encodeURIComponent(to)}`)
      .expect(200);
    expect(old.body.items.map((i: { action: string }) => i.action)).toEqual(['client.created']);

    const paged = await agent.get('/api/v1/audit?page=2&pageSize=1&entity=Client').expect(200);
    expect(paged.body).toMatchObject({ page: 2, pageSize: 1, total: 2 });
    await agent.get('/api/v1/audit?pageSize=500').expect(400);
  });

  it('H19: opções dos filtros e uso de token de API com o nome do token', async () => {
    const { user: admin, agent } = await loginAs(app, prisma, { role: 'ADMIN', name: 'Rita' });
    const created = (
      await agent
        .post('/api/v1/api-tokens')
        .send({ name: 'Zabbix', scopes: ['read'], allClients: true })
        .expect(201)
    ).body;
    const call = () =>
      request(app.getHttpServer())
        .get('/api/v1/tickets?page=1')
        .set('Authorization', `Bearer ${created.token}`);
    await call().expect(200);
    await call().expect(200);
    // Leituras: no máximo um registro por minuto, sem a query string.
    const used = await agent.get('/api/v1/audit?action=api_token.used').expect(200);
    expect(used.body.items).toEqual([
      expect.objectContaining({
        actorType: 'API_TOKEN',
        actorName: 'Token: Zabbix',
        summary: 'GET /api/v1/tickets',
      }),
    ]);
    expect(JSON.stringify(used.body)).not.toContain(created.token);

    const options = (await agent.get('/api/v1/audit/options').expect(200)).body;
    expect(options.actors).toEqual([
      { id: admin.id, name: 'Rita' },
      { id: created.apiToken.id, name: 'Token: Zabbix' },
    ]);
    expect(options.actions).toEqual(
      expect.arrayContaining(['api_token.created', 'api_token.used', 'auth.login']),
    );
    expect(options.entities).toEqual(expect.arrayContaining(['api_token']));
  });

  it('H19: gerente, analista e requisitante recebem 403', async () => {
    const client = await createClient(prisma);
    for (const options of [
      { role: 'MANAGER' },
      { role: 'ANALYST' },
      { role: 'REQUESTER', clientId: client.id },
    ] as const) {
      const user = await createUser(prisma, options);
      const { agent } = await login(app, user.email!);
      await agent.get('/api/v1/audit').expect(403);
      await agent.get('/api/v1/audit/options').expect(403);
    }
  });

  it('H19: o job diário apaga registros com mais de 7 dias', async () => {
    await prisma.auditLog.createMany({
      data: [
        { actorType: 'SYSTEM', action: 'velho', createdAt: new Date(Date.now() - 8 * DAY) },
        {
          actorType: 'SYSTEM',
          action: 'limite',
          createdAt: new Date(Date.now() - 7 * DAY + 60_000),
        },
        { actorType: 'SYSTEM', action: 'novo' },
      ],
    });
    await app.get(AuditRetentionJob).run();
    const remaining = (await prisma.auditLog.findMany()).map((r) => r.action).sort();
    expect(remaining).toEqual(['limite', 'novo']);
  });

  it('trava do job: uma segunda execução simultânea não roda', async () => {
    const service = app.get(PrismaService);
    let inner: boolean | undefined;
    const outer = await withJobLock(service, 'teste-trava', async () => {
      // Outra conexão tentando a mesma trava enquanto a primeira está ativa.
      const [row] = await prisma.$queryRaw<
        Array<{ locked: boolean }>
      >`SELECT pg_try_advisory_xact_lock(hashtext('teste-trava')) AS locked`;
      inner = row!.locked;
    });
    expect(outer).toBe(true);
    expect(inner).toBe(false);
    // Terminado o job, a trava foi liberada.
    expect(await withJobLock(service, 'teste-trava', async () => undefined)).toBe(true);
  });
});
