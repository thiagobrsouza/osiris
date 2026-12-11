import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, loginAs } from '../helpers/factories';

describe('H22: catálogo de tipos, fabricantes e modelos', () => {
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

  it('analista cadastra tipo, fabricante e modelo; nomes duplicados dão erro no campo', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const type = (
      await agent
        .post('/api/v1/catalog/types')
        .send({ name: 'Notebook', notes: 'Portáteis' })
        .expect(201)
    ).body;
    const dell = (
      await agent.post('/api/v1/catalog/manufacturers').send({ name: 'Dell' }).expect(201)
    ).body;
    const lenovo = (
      await agent.post('/api/v1/catalog/manufacturers').send({ name: 'Lenovo' }).expect(201)
    ).body;
    expect(type).toMatchObject({ name: 'Notebook', notes: 'Portáteis', modelCount: 0 });

    const dup = await agent.post('/api/v1/catalog/types').send({ name: 'notebook' }).expect(409);
    expect(dup.body.fields).toEqual([
      { field: 'name', message: 'Já existe um tipo com este nome.' },
    ]);
    await agent.post('/api/v1/catalog/manufacturers').send({ name: 'DELL ' }).expect(409);

    const model = (
      await agent
        .post('/api/v1/catalog/models')
        .send({ name: 'Latitude 5440', manufacturerId: dell.id, typeId: type.id })
        .expect(201)
    ).body;
    expect(model).toMatchObject({
      manufacturer: { name: 'Dell' },
      type: { name: 'Notebook' },
      assetCount: 0,
    });
    // Mesmo nome em outro fabricante pode; no mesmo, não.
    await agent
      .post('/api/v1/catalog/models')
      .send({ name: 'Latitude 5440', manufacturerId: lenovo.id, typeId: type.id })
      .expect(201);
    const sameMaker = await agent
      .post('/api/v1/catalog/models')
      .send({ name: 'latitude 5440', manufacturerId: dell.id, typeId: type.id })
      .expect(409);
    expect(sameMaker.body.fields[0].field).toBe('name');
    await agent
      .post('/api/v1/catalog/models')
      .send({ name: 'X', manufacturerId: dell.id, typeId: type.id })
      .expect(400);

    const models = (await agent.get(`/api/v1/catalog/models?manufacturerId=${dell.id}`).expect(200))
      .body;
    expect(models.map((m: { name: string }) => m.name)).toEqual(['Latitude 5440']);
    const types = (await agent.get('/api/v1/catalog/types').expect(200)).body;
    expect(types[0].modelCount).toBe(2);

    await agent
      .patch(`/api/v1/catalog/models/${model.id}`)
      .send({ name: 'Latitude 5450' })
      .expect(200);
    expect(
      await prisma.auditLog.count({
        where: { entity: { in: ['asset_type', 'manufacturer', 'asset_model'] } },
      }),
    ).toBe(6);
  });

  it('exclusão: só gerente/admin; item em uso é bloqueado com a lista do que o usa', async () => {
    const { agent: analyst } = await loginAs(app, prisma, { role: 'ANALYST' });
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    const type = (
      await manager.post('/api/v1/catalog/types').send({ name: 'Servidor' }).expect(201)
    ).body;
    const maker = (
      await manager.post('/api/v1/catalog/manufacturers').send({ name: 'HPE' }).expect(201)
    ).body;
    const model = (
      await manager
        .post('/api/v1/catalog/models')
        .send({ name: 'ProLiant DL380', manufacturerId: maker.id, typeId: type.id })
        .expect(201)
    ).body;

    await analyst.delete(`/api/v1/catalog/types/${type.id}`).expect(403);

    const blocked = await manager.delete(`/api/v1/catalog/manufacturers/${maker.id}`).expect(422);
    expect(blocked.body).toMatchObject({
      code: 'CATALOG_IN_USE',
      usedBy: ['Modelo HPE ProLiant DL380'],
    });

    const client = await createClient(prisma);
    await prisma.asset.create({
      data: {
        clientId: client.id,
        modelId: model.id,
        name: 'SRV-01',
        entryDate: new Date('2026-01-10'),
      },
    });
    await prisma.license.create({
      data: {
        clientId: client.id,
        modelId: model.id,
        name: 'iLO Advanced',
        quantity: 1,
        entryDate: new Date('2026-01-10'),
      },
    });
    const modelBlocked = await manager.delete(`/api/v1/catalog/models/${model.id}`).expect(422);
    expect(modelBlocked.body.usedBy).toEqual(['Ativo AST-1 SRV-01', 'Licença iLO Advanced']);

    await prisma.license.deleteMany();
    await prisma.asset.deleteMany();
    await manager.delete(`/api/v1/catalog/models/${model.id}`).expect(204);
    await manager.delete(`/api/v1/catalog/manufacturers/${maker.id}`).expect(204);
    await manager.delete(`/api/v1/catalog/types/${type.id}`).expect(204);
  });

  it('requisitante não acessa o catálogo', async () => {
    const client = await createClient(prisma);
    const { agent } = await loginAs(app, prisma, { role: 'REQUESTER', clientId: client.id });
    await agent.get('/api/v1/catalog/types').expect(403);
  });
});
