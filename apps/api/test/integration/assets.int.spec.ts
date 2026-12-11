import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { addDays, todayIso } from '../../src/common/validation/dates';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

describe('H23: ativos', () => {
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

  async function catalog() {
    const type = await prisma.assetType.create({ data: { name: 'Notebook' } });
    const maker = await prisma.manufacturer.create({ data: { name: 'Dell' } });
    return prisma.assetModel.create({
      data: { name: 'Latitude 5440', manufacturerId: maker.id, typeId: type.id },
    });
  }

  it('cadastra com patrimônio AST-n, responsável do cliente e garantia ≥ entrada; lista com filtros e situação', async () => {
    const model = await catalog();
    const client = await createClient(prisma, 'Vida Plena');
    const other = await createClient(prisma, 'Horizonte');
    const owner = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Beatriz',
    });
    const outsider = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const today = todayIso();
    const base = { clientId: client.id, modelId: model.id, entryDate: '2026-01-10' };

    const first = (
      await agent
        .post('/api/v1/assets')
        .send({
          ...base,
          name: 'NB-FIN-01',
          serial: 'SN123',
          ownerId: owner.id,
          expiryDate: addDays(today, 10),
          notes: 'Financeiro',
        })
        .expect(201)
    ).body;
    expect(first).toMatchObject({
      code: 'AST-0001',
      status: 'IN_OPERATION',
      situation: 'expiring',
      owner: { name: 'Beatriz' },
      model: { name: 'Latitude 5440', manufacturer: 'Dell', type: 'Notebook' },
      licenses: [],
    });
    await agent
      .post('/api/v1/assets')
      .send({ ...base, name: 'NB-FIN-02', status: 'MAINTENANCE', expiryDate: addDays(today, -1) })
      .expect(201);
    await agent
      .post('/api/v1/assets')
      .send({ ...base, name: 'NB-RH-01' })
      .expect(201);

    const bad = await agent
      .post('/api/v1/assets')
      .send({ ...base, name: 'X1', expiryDate: '2025-12-31' })
      .expect(400);
    expect(bad.body.fields).toEqual([
      { field: 'expiryDate', message: 'A garantia não pode ser anterior à data de entrada.' },
    ]);
    const wrongOwner = await agent
      .post('/api/v1/assets')
      .send({ ...base, name: 'X1', ownerId: outsider.id })
      .expect(422);
    expect(wrongOwner.body.fields[0].field).toBe('ownerId');

    const all = (await agent.get('/api/v1/assets?sort=number&dir=asc').expect(200)).body;
    expect(all.items.map((a: { code: string }) => a.code)).toEqual([
      'AST-0001',
      'AST-0002',
      'AST-0003',
    ]);
    expect(all.totals).toEqual({ active: 3, valid: 1, expiring: 1, expired: 1, archived: 0 });
    const q = async (query: string) =>
      (await agent.get(`/api/v1/assets?${query}`).expect(200)).body.items.map(
        (a: { name: string }) => a.name,
      );
    expect(await q('status=MAINTENANCE')).toEqual(['NB-FIN-02']);
    expect(await q('situation=expired')).toEqual(['NB-FIN-02']);
    expect(await q('search=ast-1')).toEqual(['NB-FIN-01']);
    expect(await q('search=sn12')).toEqual(['NB-FIN-01']);
    expect(await q(`manufacturerId=${model.manufacturerId}&search=RH`)).toEqual(['NB-RH-01']);
    expect(await q(`clientId=${other.id}`)).toEqual([]);
  });

  it('arquivar tira da lista padrão; filtro Arquivados e desarquivar; excluir só gerente/admin', async () => {
    const model = await catalog();
    const client = await createClient(prisma);
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    const asset = (
      await agent
        .post('/api/v1/assets')
        .send({ clientId: client.id, modelId: model.id, name: 'SRV-01', entryDate: '2026-01-01' })
        .expect(201)
    ).body;

    expect(
      (await agent.post(`/api/v1/assets/${asset.id}/archive`).expect(200)).body.situation,
    ).toBe('archived');
    expect((await agent.get('/api/v1/assets').expect(200)).body.total).toBe(0);
    expect((await agent.get('/api/v1/assets?situation=archived').expect(200)).body.total).toBe(1);
    await agent.post(`/api/v1/assets/${asset.id}/unarchive`).expect(200);
    expect((await agent.get('/api/v1/assets').expect(200)).body.total).toBe(1);

    await agent.delete(`/api/v1/assets/${asset.id}`).expect(403);
    await manager.delete(`/api/v1/assets/${asset.id}`).expect(204);
    expect(await prisma.auditLog.count({ where: { entity: 'asset' } })).toBe(4);
  });

  it('isolamento: analista sem o cliente não vê nem altera (404) e não cadastra para ele', async () => {
    const model = await catalog();
    const mine = await createClient(prisma);
    const theirs = await createClient(prisma);
    const analyst = await createUser(prisma, { role: 'ANALYST', allClients: false });
    await prisma.userClient.create({ data: { userId: analyst.id, clientId: mine.id } });
    const agent = withCsrf(await login(app, analyst.email!));
    const foreign = await prisma.asset.create({
      data: {
        clientId: theirs.id,
        modelId: model.id,
        name: 'SECRETO',
        entryDate: new Date('2026-01-01'),
      },
    });

    expect((await agent.get('/api/v1/assets').expect(200)).body.total).toBe(0);
    await agent.get(`/api/v1/assets/${foreign.id}`).expect(404);
    await agent.patch(`/api/v1/assets/${foreign.id}`).send({ name: 'Outro nome' }).expect(404);
    await agent.post(`/api/v1/assets/${foreign.id}/archive`).expect(404);
    const create = await agent
      .post('/api/v1/assets')
      .send({ clientId: theirs.id, modelId: model.id, name: 'NOVO', entryDate: '2026-01-01' })
      .expect(422);
    expect(create.body.fields[0].field).toBe('clientId');
  });

  it('chamado vincula um ativo do mesmo cliente, com histórico; trocar o cliente tira o vínculo', async () => {
    const model = await catalog();
    const client = await createClient(prisma);
    const other = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const otherRequester = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const asset = await prisma.asset.create({
      data: {
        clientId: client.id,
        modelId: model.id,
        name: 'NB-01',
        entryDate: new Date('2026-01-01'),
      },
    });
    const foreign = await prisma.asset.create({
      data: {
        clientId: other.id,
        modelId: model.id,
        name: 'NB-02',
        entryDate: new Date('2026-01-01'),
      },
    });
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const base = {
      clientId: client.id,
      requesterId: requester.id,
      subject: 'Tela',
      description: 'Piscando',
    };

    const wrong = await agent
      .post('/api/v1/tickets')
      .send({ ...base, assetId: foreign.id })
      .expect(422);
    expect(wrong.body.fields[0].field).toBe('assetId');
    const ticket = (
      await agent
        .post('/api/v1/tickets')
        .send({ ...base, assetId: asset.id })
        .expect(201)
    ).body;
    expect(ticket.asset).toEqual({ id: asset.id, label: 'AST-0001 NB-01' });

    const moved = (
      await agent
        .patch(`/api/v1/tickets/${ticket.id}`)
        .send({ version: ticket.version, clientId: other.id, requesterId: otherRequester.id })
        .expect(200)
    ).body;
    expect(moved.asset).toBeNull();
    const change = moved.events.find((e: { type: string }) => e.type === 'CHANGE');
    expect(change.changes).toContainEqual({ field: 'asset', from: 'AST-0001 NB-01', to: null });
  });
});
