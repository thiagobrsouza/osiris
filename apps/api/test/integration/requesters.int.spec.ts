import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, TEST_PASSWORD } from '../helpers/factories';

describe('H07: requisitantes', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mailer: MemoryMailer;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    mailer = app.get(Mailer) as MemoryMailer;
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await seed(prisma, { sampleData: false });
    mailer.clear();
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('H07: cadastra como Pendente e envia o convite quando marcado', async () => {
    const client = await createClient(prisma);
    const { agent } = await loginAs(app, prisma);
    const res = await agent
      .post(`/api/v1/clients/${client.id}/requesters`)
      .send({ name: 'Beatriz Lima', email: 'Beatriz@VidaPlena.test', phone: '(11) 3333-4444' })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Beatriz Lima',
      email: 'beatriz@vidaplena.test',
      phone: '(11) 3333-4444',
      status: 'PENDING',
      clientId: client.id,
    });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(mailer.lastTo('beatriz@vidaplena.test')?.subject).toBe('Seu acesso ao Osiris');

    const silent = await agent
      .post(`/api/v1/clients/${client.id}/requesters`)
      .send({ name: 'Sem Convite', email: 'sem@vidaplena.test', sendInvite: false })
      .expect(201);
    expect(silent.body.phone).toBeNull();
    expect(mailer.lastTo('sem@vidaplena.test')).toBeUndefined();
    expect(await prisma.user.findUniqueOrThrow({ where: { id: res.body.id } })).toMatchObject({
      role: 'REQUESTER',
      createdById: expect.any(String),
    });
  });

  it('H07: e-mail repetido (409 no campo) e dados inválidos (400)', async () => {
    const client = await createClient(prisma);
    const { user, agent } = await loginAs(app, prisma);
    const dup = await agent
      .post(`/api/v1/clients/${client.id}/requesters`)
      .send({ name: 'Dup', email: user.email })
      .expect(409);
    expect(dup.body.fields).toEqual([
      { field: 'email', message: 'Já existe um usuário com este e-mail.' },
    ]);
    const bad = await agent
      .post(`/api/v1/clients/${client.id}/requesters`)
      .send({ name: 'X', email: 'x', phone: 'abc' })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'email',
      'name',
      'phone',
    ]);
  });

  it('H07: lista com status, busca e reenvio de convite', async () => {
    const client = await createClient(prisma);
    await createUser(prisma, { role: 'REQUESTER', clientId: client.id, name: 'Ana Ativa' });
    const pending = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Paulo Pendente',
      status: 'PENDING',
      extra: { passwordHash: null },
    });
    await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Ivo Inativo',
      status: 'INACTIVE',
    });
    await createUser(prisma, {
      role: 'REQUESTER',
      clientId: (await createClient(prisma)).id,
      name: 'De Outro Cliente',
    });
    const { agent } = await loginAs(app, prisma);

    const list = await agent.get(`/api/v1/clients/${client.id}/requesters`).expect(200);
    expect(
      list.body.items.map((r: { name: string; status: string }) => [r.name, r.status]),
    ).toEqual([
      ['Ana Ativa', 'ACTIVE'],
      ['Ivo Inativo', 'INACTIVE'],
      ['Paulo Pendente', 'PENDING'],
    ]);
    expect(
      (await agent.get(`/api/v1/clients/${client.id}/requesters?status=PENDING`).expect(200)).body
        .total,
    ).toBe(1);
    expect(
      (await agent.get(`/api/v1/clients/${client.id}/requesters?search=ivo`).expect(200)).body
        .total,
    ).toBe(1);

    await agent.post(`/api/v1/users/${pending.id}/invite`).expect(204);
    expect(mailer.lastTo(pending.email!)).toBeDefined();
  });

  it('H07: inativar encerra as sessões e impede o login; reativar volta a permitir', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const session = await login(app, requester.email!);
    const { agent } = await loginAs(app, prisma);

    await agent
      .patch(`/api/v1/requesters/${requester.id}`)
      .send({ status: 'INACTIVE', name: 'Novo Nome' })
      .expect(200);
    await session.agent.get('/api/v1/auth/me').expect(401);
    await session.agent
      .post('/api/v1/auth/login')
      .send({ email: requester.email, password: TEST_PASSWORD })
      .expect(401);
    expect(
      await prisma.auditLog.count({
        where: { action: 'requester.inactivated', entityId: requester.id },
      }),
    ).toBe(1);

    const back = await agent
      .patch(`/api/v1/requesters/${requester.id}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
    expect(back.body).toMatchObject({ status: 'ACTIVE', name: 'Novo Nome' });
    await login(app, requester.email!);
  });

  it('H07: pendente não pode ser marcado ativo; anonimizado não pode ser editado', async () => {
    const client = await createClient(prisma);
    const pending = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      status: 'PENDING',
      extra: { passwordHash: null },
    });
    const anon = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      status: 'ANONYMIZED',
    });
    const { agent } = await loginAs(app, prisma);
    expect(
      (await agent.patch(`/api/v1/requesters/${pending.id}`).send({ status: 'ACTIVE' }).expect(422))
        .body.code,
    ).toBe('USER_NOT_ACTIVATED');
    expect(
      (await agent.patch(`/api/v1/requesters/${anon.id}`).send({ name: 'Volta' }).expect(422)).body
        .code,
    ).toBe('ANONYMIZED');
  });

  it('exclusão: analista 403; gerente exclui', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const { agent: analyst } = await loginAs(app, prisma, { role: 'ANALYST' });
    await analyst.delete(`/api/v1/requesters/${requester.id}`).expect(403);
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    await manager.delete(`/api/v1/requesters/${requester.id}`).expect(204);
    await manager.get(`/api/v1/requesters/${requester.id}`).expect(404);
  });

  it('H07 isolamento: analista não associado ao cliente não vê nem altera seus requisitantes (404)', async () => {
    const [mine, other] = [await createClient(prisma, 'Meu'), await createClient(prisma, 'Outro')];
    const foreign = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: other.id,
      status: 'PENDING',
    });
    const { agent } = await loginAs(app, prisma, {
      role: 'ANALYST',
      allClients: false,
      extra: { clients: { create: { clientId: mine.id } } },
    });

    await agent.get(`/api/v1/clients/${other.id}/requesters`).expect(404);
    await agent
      .post(`/api/v1/clients/${other.id}/requesters`)
      .send({ name: 'Intruso', email: 'i@outro.test' })
      .expect(404);
    await agent.get(`/api/v1/requesters/${foreign.id}`).expect(404);
    await agent.patch(`/api/v1/requesters/${foreign.id}`).send({ status: 'INACTIVE' }).expect(404);
    await agent.post(`/api/v1/users/${foreign.id}/invite`).expect(404);
    await agent.get(`/api/v1/clients/${mine.id}/requesters`).expect(200);
    await agent.get('/api/v1/clients/0190a000-0000-7000-8000-000000000000/requesters').expect(404);
    expect(await prisma.user.count({ where: { email: 'i@outro.test' } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: foreign.id } })).status).toBe(
      'PENDING',
    );
  });

  it('requisitante não usa a gestão de requisitantes (403) nem enxerga usuário interno por aqui', async () => {
    const client = await createClient(prisma);
    const { agent } = await loginAs(app, prisma, { role: 'REQUESTER', clientId: client.id });
    await agent.get(`/api/v1/clients/${client.id}/requesters`).expect(403);
    const { agent: analyst } = await loginAs(app, prisma);
    const internal = await createUser(prisma, { role: 'ANALYST' });
    await analyst.get(`/api/v1/requesters/${internal.id}`).expect(404);
  });
});
