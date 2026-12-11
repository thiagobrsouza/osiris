import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { addDays, todayIso } from '../../src/common/validation/dates';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

describe('H21: tokens de API', () => {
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

  const bearer = (token: string) => ({
    get: (url: string) =>
      request(app.getHttpServer()).get(url).set('Authorization', `Bearer ${token}`),
    post: (url: string) =>
      request(app.getHttpServer()).post(url).set('Authorization', `Bearer ${token}`),
    patch: (url: string) =>
      request(app.getHttpServer()).patch(url).set('Authorization', `Bearer ${token}`),
    delete: (url: string) =>
      request(app.getHttpServer()).delete(url).set('Authorization', `Bearer ${token}`),
  });

  it('só admin gerencia; valor exibido uma única vez e guardado só como hash; validação', async () => {
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    await manager.get('/api/v1/api-tokens').expect(403);
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN', name: 'Rita' });

    const bad = await agent
      .post('/api/v1/api-tokens')
      .send({ name: 'x', scopes: ['admin'], allClients: false, clientIds: [] })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'name',
      'scopes.0',
    ]);
    const noClients = await agent
      .post('/api/v1/api-tokens')
      .send({ name: 'Zabbix', scopes: ['read'] })
      .expect(400);
    expect(noClients.body.fields).toEqual([
      { field: 'clientIds', message: 'Escolha os clientes ou marque "Todos os clientes".' },
    ]);
    const past = await agent
      .post('/api/v1/api-tokens')
      .send({
        name: 'Zabbix',
        scopes: ['read'],
        allClients: true,
        expiresOn: addDays(todayIso(), -1),
      })
      .expect(422);
    expect(past.body.fields[0].field).toBe('expiresOn');

    const created = (
      await agent
        .post('/api/v1/api-tokens')
        .send({ name: 'Zabbix', scopes: ['read', 'read'], allClients: true, expiresOn: todayIso() })
        .expect(201)
    ).body;
    expect(created.token).toMatch(/^osr_[\w-]{40,}$/);
    expect(created.apiToken).toMatchObject({
      name: 'Zabbix',
      scopes: ['read'],
      allClients: true,
      status: 'ACTIVE',
      prefix: created.token.slice(0, 10),
      createdBy: { name: 'Rita' },
    });
    const stored = await prisma.apiToken.findUniqueOrThrow({ where: { id: created.apiToken.id } });
    expect(stored.tokenHash).not.toContain(created.token.slice(4));
    const list = (await agent.get('/api/v1/api-tokens').expect(200)).body;
    expect(JSON.stringify(list)).not.toContain(created.token);
    expect(JSON.stringify(list)).not.toContain('tokenHash');
    const audit = await prisma.auditLog.findMany({ where: { action: 'api_token.created' } });
    expect(JSON.stringify(audit)).not.toContain(created.token);
  });

  it('respeita escopos e clientes; inválido, expirado ou revogado dá 401; revogar vale na hora', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    const acme = await createClient(prisma, 'Acme');
    const beta = await createClient(prisma, 'Beta');
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: acme.id });
    const betaRequester = await createUser(prisma, { role: 'REQUESTER', clientId: beta.id });
    const make = async (body: object) =>
      (
        await agent
          .post('/api/v1/api-tokens')
          .send({ name: 'Integração', ...body })
          .expect(201)
      ).body;

    const reader = bearer((await make({ scopes: ['read'], clientIds: [acme.id] })).token);
    const clients = (await reader.get('/api/v1/clients').expect(200)).body;
    expect(clients.items.map((c: { name: string }) => c.name)).toEqual(['Acme']);
    await reader.get(`/api/v1/clients/${beta.id}`).expect(404);
    // Só leitura: criar chamado exige o escopo tickets:write.
    const ticket = {
      clientId: acme.id,
      requesterId: requester.id,
      subject: 'Link caiu',
      description: 'Alerta do Zabbix',
    };
    expect((await reader.post('/api/v1/tickets').send(ticket).expect(403)).body.code).toBe(
      'TOKEN_SCOPE',
    );
    // Rotas não liberadas para token recusam mesmo sem CSRF/cookie.
    expect((await reader.get('/api/v1/users').expect(403)).body.code).toBe('TOKEN_FORBIDDEN');
    expect((await reader.get('/api/v1/api-tokens').expect(403)).body.code).toBe('TOKEN_FORBIDDEN');

    const writerToken = await make({ scopes: ['read', 'tickets:write'], clientIds: [acme.id] });
    const writer = bearer(writerToken.token);
    const opened = (await writer.post('/api/v1/tickets').send(ticket).expect(201)).body;
    expect(opened).toMatchObject({ subject: 'Link caiu', client: { name: 'Acme' } });
    const reply = await writer
      .post(`/api/v1/tickets/${opened.id}/events`)
      .send({ type: 'NOTE', body: 'Link normalizado.' })
      .expect(201);
    expect(reply.body.events.at(-1)).toMatchObject({ body: 'Link normalizado.', author: null });
    await writer
      .post('/api/v1/tickets')
      .send({ ...ticket, clientId: beta.id, requesterId: betaRequester.id })
      .expect(404);
    // Excluir não é liberado para token.
    expect((await writer.delete(`/api/v1/tickets/${opened.id}`).expect(403)).body.code).toBe(
      'TOKEN_FORBIDDEN',
    );
    expect(
      (await prisma.apiToken.findUniqueOrThrow({ where: { id: writerToken.apiToken.id } }))
        .lastUsedAt,
    ).not.toBeNull();

    // Inválido, expirado e revogado: 401.
    expect((await bearer('osr_inexistente').get('/api/v1/tickets').expect(401)).body.code).toBe(
      'TOKEN_INVALID',
    );
    const expiring = await make({ scopes: ['read'], allClients: true });
    await prisma.apiToken.update({
      where: { id: expiring.apiToken.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await bearer(expiring.token).get('/api/v1/tickets').expect(401);
    expect(
      (await agent.get('/api/v1/api-tokens').expect(200)).body.find(
        (t: { id: string }) => t.id === expiring.apiToken.id,
      ).status,
    ).toBe('EXPIRED');

    await writer.get('/api/v1/tickets').expect(200);
    const revoked = (
      await agent.post(`/api/v1/api-tokens/${writerToken.apiToken.id}/revoke`).expect(201)
    ).body;
    expect(revoked.status).toBe('REVOKED');
    await writer.get('/api/v1/tickets').expect(401);
    expect(await prisma.auditLog.count({ where: { action: 'api_token.revoked' } })).toBe(1);
  });
});
