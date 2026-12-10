import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import { withCnpjCheckDigits } from '../../src/common/validation/cnpj';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

const CNPJ = withCnpjCheckDigits('112223330001');
const FORMATTED = `${CNPJ.slice(0, 2)}.${CNPJ.slice(2, 5)}.${CNPJ.slice(5, 8)}/${CNPJ.slice(8, 12)}-${CNPJ.slice(12)}`;

describe('H06: clientes', () => {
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

  it('H06: cria com nome, CNPJ válido, endereço, notas e informações adicionais; aparece na lista', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const res = await agent
      .post('/api/v1/clients')
      .send({
        name: 'Clínica Vida Plena',
        cnpj: FORMATTED,
        address: 'Rua das Flores, 100',
        notes: 'Atendimento das 8h às 18h',
        extraInfo: [{ key: 'Contrato', value: 'Mensal' }],
      })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Clínica Vida Plena',
      cnpj: CNPJ,
      extraInfo: [{ key: 'Contrato', value: 'Mensal' }],
      archivedAt: null,
      requesterCount: 0,
    });
    const list = await agent.get('/api/v1/clients').expect(200);
    expect(list.body.items.map((c: { name: string }) => c.name)).toEqual(['Clínica Vida Plena']);
    expect(await prisma.auditLog.count({ where: { action: 'client.created' } })).toBe(1);
  });

  it('H06: CNPJ inválido (400) ou já cadastrado (409) aparece no campo', async () => {
    const { agent } = await loginAs(app, prisma);
    const invalid = await agent
      .post('/api/v1/clients')
      .send({ name: 'X Ltda', cnpj: '11.222.333/0001-00' })
      .expect(400);
    expect(invalid.body.fields).toEqual([
      { field: 'cnpj', message: 'CNPJ inválido. Confira os 14 números.' },
    ]);
    await agent.post('/api/v1/clients').send({ name: 'Primeiro', cnpj: CNPJ }).expect(201);
    const dup = await agent
      .post('/api/v1/clients')
      .send({ name: 'Segundo', cnpj: FORMATTED })
      .expect(409);
    expect(dup.body).toMatchObject({ code: 'CNPJ_TAKEN', fields: [{ field: 'cnpj' }] });
    await agent.post('/api/v1/clients').send({ name: 'X', cnpj: CNPJ, extra: true }).expect(400);
  });

  it('H06: edita e troca o CNPJ (com checagem de repetido)', async () => {
    const { agent } = await loginAs(app, prisma);
    const [a, b] = [await createClient(prisma, 'Alfa'), await createClient(prisma, 'Beta')];
    const res = await agent
      .patch(`/api/v1/clients/${a.id}`)
      .send({ name: 'Alfa Ltda', address: '', extraInfo: [] })
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Alfa Ltda', address: null });
    await agent.patch(`/api/v1/clients/${a.id}`).send({ cnpj: b.cnpj }).expect(409);
    await agent.patch(`/api/v1/clients/${a.id}`).send({ cnpj: a.cnpj }).expect(200);
  });

  it('H06: busca por nome ou CNPJ, paginação, aba "Arquivados" e desarquivar', async () => {
    const { agent } = await loginAs(app, prisma);
    const vida = await createClient(prisma, 'Clínica Vida');
    await createClient(prisma, 'Construtora Horizonte');
    await createClient(prisma, 'Escola Aurora');
    expect((await agent.get('/api/v1/clients?search=vida').expect(200)).body.total).toBe(1);
    const byCnpj = await agent
      .get(
        `/api/v1/clients?search=${encodeURIComponent(vida.cnpj.slice(0, 2) + '.' + vida.cnpj.slice(2, 5))}`,
      )
      .expect(200);
    expect(byCnpj.body.items.map((c: { id: string }) => c.id)).toContain(vida.id);
    const paged = await agent.get('/api/v1/clients?page=2&pageSize=2').expect(200);
    expect(paged.body).toMatchObject({ total: 3, page: 2 });
    expect(paged.body.items).toHaveLength(1);

    const archived = await agent.post(`/api/v1/clients/${vida.id}/archive`).expect(200);
    expect(archived.body.archivedAt).toBeTruthy();
    expect((await agent.get('/api/v1/clients').expect(200)).body.total).toBe(2);
    const tab = await agent.get('/api/v1/clients?archived=true').expect(200);
    expect(tab.body.items.map((c: { id: string }) => c.id)).toEqual([vida.id]);
    expect(tab.body.totals).toEqual({ active: 2, archived: 1 });
    await agent.delete(`/api/v1/clients/${vida.id}/archive`).expect(200);
    expect((await agent.get('/api/v1/clients').expect(200)).body.total).toBe(3);
    expect(
      await prisma.auditLog.count({
        where: { action: { in: ['client.archived', 'client.unarchived'] } },
      }),
    ).toBe(2);
  });

  it('H06: analista não exclui (403); gerente/admin excluem e os requisitantes vão junto', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const { agent: analyst } = await loginAs(app, prisma, { role: 'ANALYST' });
    await analyst.delete(`/api/v1/clients/${client.id}`).expect(403);
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    await manager.delete(`/api/v1/clients/${client.id}`).expect(204);
    expect(await prisma.client.count()).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: requester.id } })).toBeNull();
    await manager.delete(`/api/v1/clients/${client.id}`).expect(404);
  });

  it('isolamento: analista associado só vê e altera os próprios clientes (404 fora do escopo)', async () => {
    const [mine, other] = [await createClient(prisma, 'Meu'), await createClient(prisma, 'Outro')];
    const analyst = await createUser(prisma, {
      role: 'ANALYST',
      allClients: false,
      extra: { clients: { create: { clientId: mine.id } } },
    });
    const { agent } = await loginAs(app, prisma, {
      role: 'MANAGER',
      allClients: false,
      extra: { clients: { create: { clientId: mine.id } } },
    });
    const self = withCsrf(await login(app, analyst.email!));

    for (const a of [self, agent]) {
      const list = await a.get('/api/v1/clients').expect(200);
      expect(list.body.items.map((c: { id: string }) => c.id)).toEqual([mine.id]);
      await a.get(`/api/v1/clients/${other.id}`).expect(404);
      await a.patch(`/api/v1/clients/${other.id}`).send({ name: 'Invadido' }).expect(404);
      await a.post(`/api/v1/clients/${other.id}/archive`).expect(404);
      expect((await a.get(`/api/v1/clients?search=Outro`).expect(200)).body.total).toBe(0);
    }
    await agent.delete(`/api/v1/clients/${other.id}`).expect(404);
    expect((await prisma.client.findUniqueOrThrow({ where: { id: other.id } })).name).toBe('Outro');
  });

  it('isolamento: quem cadastra um cliente passa a vê-lo; requisitante não acessa clientes (403)', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST', allClients: false });
    const created = await agent
      .post('/api/v1/clients')
      .send({ name: 'Novo Cliente', cnpj: CNPJ })
      .expect(201);
    await agent.get(`/api/v1/clients/${created.body.id}`).expect(200);
    const { agent: requester } = await loginAs(app, prisma, {
      role: 'REQUESTER',
      clientId: created.body.id,
    });
    await requester.get('/api/v1/clients').expect(403);
    await requester.get(`/api/v1/clients/${created.body.id}`).expect(403);
  });
});
