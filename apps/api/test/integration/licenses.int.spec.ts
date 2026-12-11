import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayIso } from '../../src/common/validation/dates';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

describe('H24: licenças', () => {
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

  async function setup() {
    const type = await prisma.assetType.create({ data: { name: 'Software' } });
    const maker = await prisma.manufacturer.create({ data: { name: 'Microsoft' } });
    const model = await prisma.assetModel.create({
      data: { name: 'Microsoft 365', manufacturerId: maker.id, typeId: type.id },
    });
    const client = await createClient(prisma, 'Vida Plena');
    const other = await createClient(prisma, 'Horizonte');
    const asset = (clientId: string, name: string) =>
      prisma.asset.create({
        data: { clientId, modelId: model.id, name, entryDate: new Date('2026-01-01') },
      });
    const assets = [
      await asset(client.id, 'NB-01'),
      await asset(client.id, 'NB-02'),
      await asset(client.id, 'NB-03'),
    ];
    const foreign = await asset(other.id, 'NB-OUT');
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const create = async (over: Record<string, unknown> = {}) =>
      (
        await agent
          .post('/api/v1/licenses')
          .send({
            name: 'Microsoft 365 E3',
            serialKey: 'M365-4410',
            quantity: 2,
            modelId: model.id,
            clientId: client.id,
            entryDate: '2026-01-01',
            ...over,
          })
          .expect(201)
      ).body;
    return { model, client, other, assets, foreign, agent, create };
  }

  it('cadastra e mostra disponíveis/total e situação; totais do topo', async () => {
    const { agent, create, client, model } = await setup();
    const today = todayIso();
    const license = await create({ expiryDate: addDays(today, 200) });
    expect(license).toMatchObject({
      quantity: 2,
      used: 0,
      available: 2,
      situation: 'available',
      assets: [],
    });
    await create({ name: 'Adobe', quantity: 10, expiryDate: addDays(today, 10) });
    await create({ name: 'Antigo', quantity: 3, expiryDate: addDays(today, -1) });

    const zero = await agent
      .post('/api/v1/licenses')
      .send({
        name: 'X1',
        quantity: 0,
        modelId: model.id,
        clientId: client.id,
        entryDate: '2026-01-01',
      })
      .expect(400);
    expect(zero.body.fields).toEqual([{ field: 'quantity', message: 'A quantidade mínima é 1.' }]);

    const list = (await agent.get('/api/v1/licenses').expect(200)).body;
    expect(list.totals).toMatchObject({
      seats: 15,
      available: 15,
      expiringSoon: 1,
      counts: { available: 1, expiring: 1, expired: 1, exhausted: 0, all: 3 },
    });
    expect(
      (await agent.get('/api/v1/licenses?situation=expiring').expect(200)).body.items.map(
        (l: { name: string }) => l.name,
      ),
    ).toEqual(['Adobe']);
    expect((await agent.get('/api/v1/licenses?search=adob').expect(200)).body.total).toBe(1);
  });

  it('associa em lote: saldo cai 1 por ativo; sem saldo nada é associado; desassociar devolve; quantidade não cai abaixo do uso', async () => {
    const { agent, create, assets, foreign } = await setup();
    const license = await create({ quantity: 2 });
    const other = await create({ name: 'Antivírus', quantity: 5 });

    const tooMany = await agent
      .post('/api/v1/licenses/assign')
      .send({ licenseIds: [license.id, other.id], assetIds: assets.map((a) => a.id) })
      .expect(422);
    expect(tooMany.body.code).toBe('NO_SEATS');
    expect(tooMany.body.message).toContain('Sem licenças disponíveis');
    expect(await prisma.assetLicense.count()).toBe(0);

    const result = (
      await agent
        .post('/api/v1/licenses/assign')
        .send({ licenseIds: [license.id, other.id], assetIds: [assets[0]!.id, assets[1]!.id] })
        .expect(200)
    ).body;
    expect(result).toEqual({ created: 4 });
    // Repetir não consome de novo.
    await agent
      .post('/api/v1/licenses/assign')
      .send({ licenseIds: [license.id], assetIds: [assets[0]!.id] })
      .expect(200);
    let detail = (await agent.get(`/api/v1/licenses/${license.id}`).expect(200)).body;
    expect(detail).toMatchObject({ used: 2, available: 0, situation: 'exhausted' });
    expect(detail.assets.map((a: { code: string }) => a.code)).toEqual(['AST-0001', 'AST-0002']);

    const otherClient = await agent
      .post('/api/v1/licenses/assign')
      .send({ licenseIds: [other.id], assetIds: [foreign.id] })
      .expect(422);
    expect(otherClient.body.code).toBe('ASSET_OTHER_CLIENT');

    const reduce = await agent
      .patch(`/api/v1/licenses/${other.id}`)
      .send({ quantity: 1 })
      .expect(422);
    expect(reduce.body.fields[0].field).toBe('quantity');
    await agent.patch(`/api/v1/licenses/${other.id}`).send({ quantity: 2 }).expect(200);

    detail = (
      await agent.delete(`/api/v1/licenses/${license.id}/assets/${assets[0]!.id}`).expect(200)
    ).body;
    expect(detail).toMatchObject({ used: 1, available: 1, situation: 'available' });
    const asset = (await agent.get(`/api/v1/assets/${assets[1]!.id}`).expect(200)).body;
    expect(asset.licenses.map((l: { name: string }) => l.name)).toEqual([
      'Antivírus',
      'Microsoft 365 E3',
    ]);
  });

  it('concorrência: dois pedidos pela última unidade, só um associa', async () => {
    const { agent, create, assets } = await setup();
    const license = await create({ quantity: 1 });
    const results = await Promise.all(
      [assets[0]!, assets[1]!, assets[2]!].map((a) =>
        agent.post('/api/v1/licenses/assign').send({ licenseIds: [license.id], assetIds: [a.id] }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 422, 422]);
    expect(await prisma.assetLicense.count({ where: { licenseId: license.id } })).toBe(1);
  });

  it('isolamento: analista sem o cliente não vê, não associa e não cadastra (404/422)', async () => {
    const { create, client, assets, model } = await setup();
    const license = await create();
    const other = await createClient(prisma);
    const analyst = await createUser(prisma, { role: 'ANALYST', allClients: false });
    await prisma.userClient.create({ data: { userId: analyst.id, clientId: other.id } });
    const agent = withCsrf(await login(app, analyst.email!));

    expect((await agent.get('/api/v1/licenses').expect(200)).body).toMatchObject({
      total: 0,
      totals: { seats: 0 },
    });
    await agent.get(`/api/v1/licenses/${license.id}`).expect(404);
    await agent
      .post('/api/v1/licenses/assign')
      .send({ licenseIds: [license.id], assetIds: [assets[0]!.id] })
      .expect(404);
    await agent.delete(`/api/v1/licenses/${license.id}/assets/${assets[0]!.id}`).expect(404);
    const create2 = await agent
      .post('/api/v1/licenses')
      .send({
        name: 'Outra',
        quantity: 1,
        modelId: model.id,
        clientId: client.id,
        entryDate: '2026-01-01',
      })
      .expect(422);
    expect(create2.body.fields[0].field).toBe('clientId');
  });
});
