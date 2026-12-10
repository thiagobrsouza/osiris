import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, type LoggedAgent } from '../helpers/factories';

/** Agente com o cabeçalho CSRF já aplicado nas escritas. */
function withCsrf({ agent, csrf }: LoggedAgent) {
  return {
    get: (path: string) => agent.get(path),
    post: (path: string) => agent.post(path).set('X-CSRF-Token', csrf),
    patch: (path: string) => agent.patch(path).set('X-CSRF-Token', csrf),
  };
}

describe('H05: gestão de usuários internos', () => {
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

  async function adminAgent() {
    const admin = await createUser(prisma, { role: 'ADMIN', name: 'Admin Principal' });
    return { admin, agent: withCsrf(await login(app, admin.email!)) };
  }

  it('H05: cria usuário com perfil e clientes; fica Pendente e recebe o convite', async () => {
    const { agent } = await adminAgent();
    const [vida, horizonte] = [
      await createClient(prisma, 'Vida'),
      await createClient(prisma, 'Horizonte'),
    ];
    const res = await agent
      .post('/api/v1/users')
      .send({
        name: 'Lucas Ferreira',
        email: 'Lucas@Osiris.test',
        role: 'ANALYST',
        clientIds: [vida.id, horizonte.id],
        mfaRequired: true,
      })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Lucas Ferreira',
      email: 'lucas@osiris.test',
      role: 'ANALYST',
      status: 'PENDING',
      allClients: false,
      mfaRequired: true,
      clients: [{ name: 'Horizonte' }, { name: 'Vida' }],
    });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(mailer.lastTo('lucas@osiris.test')?.subject).toBe('Seu acesso ao Osiris');
    expect(
      await prisma.auditLog.count({ where: { action: 'user.created', entityId: res.body.id } }),
    ).toBe(1);
  });

  it('H05: sem convite, "todos os clientes" e admin sempre vê todos', async () => {
    const { agent } = await adminAgent();
    const client = await createClient(prisma);
    const all = await agent
      .post('/api/v1/users')
      .send({
        name: 'Gerente',
        email: 'g@osiris.test',
        role: 'MANAGER',
        allClients: true,
        sendInvite: false,
      })
      .expect(201);
    expect(all.body).toMatchObject({ allClients: true, clients: [] });
    const admin = await agent
      .post('/api/v1/users')
      .send({
        name: 'Outro Admin',
        email: 'a2@osiris.test',
        role: 'ADMIN',
        clientIds: [client.id],
        sendInvite: false,
      })
      .expect(201);
    expect(admin.body).toMatchObject({ allClients: true, clients: [] });
    expect(mailer.sent).toHaveLength(0);
  });

  it('H05: e-mail repetido (409 no campo), dados inválidos (400) e cliente inexistente (422)', async () => {
    const { admin, agent } = await adminAgent();
    const dup = await agent
      .post('/api/v1/users')
      .send({ name: 'Dup', email: admin.email!.toUpperCase(), role: 'ANALYST' })
      .expect(409);
    expect(dup.body).toMatchObject({
      code: 'EMAIL_TAKEN',
      fields: [{ field: 'email', message: 'Já existe um usuário com este e-mail.' }],
    });
    const bad = await agent
      .post('/api/v1/users')
      .send({ name: 'X', email: 'nao-e-email', role: 'REQUESTER' })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'email',
      'name',
      'role',
    ]);
    await agent
      .post('/api/v1/users')
      .send({ name: 'Ok', email: 'ok@osiris.test', role: 'ANALYST', extra: 1 })
      .expect(400);
    await agent
      .post('/api/v1/users')
      .send({
        name: 'Ok',
        email: 'ok@osiris.test',
        role: 'ANALYST',
        clientIds: ['0190a000-0000-7000-8000-000000000000'],
      })
      .expect(422);
  });

  it('H05: lista com totais, filtros por perfil, status e busca; requisitantes ficam de fora', async () => {
    const { agent } = await adminAgent();
    const client = await createClient(prisma);
    await createUser(prisma, { name: 'Ana Analista', role: 'ANALYST' });
    await createUser(prisma, { name: 'Bruno Gerente', role: 'MANAGER' });
    await createUser(prisma, { name: 'Caio Pendente', role: 'ANALYST', status: 'PENDING' });
    await createUser(prisma, { name: 'Dora Arquivada', role: 'ANALYST', status: 'ARCHIVED' });
    await createUser(prisma, { name: 'Requisitante', role: 'REQUESTER', clientId: client.id });

    const all = await agent.get('/api/v1/users').expect(200);
    expect(all.body.totals).toEqual({ total: 5, active: 3, pending: 1, archived: 1 });
    expect(all.body.items.map((u: { name: string }) => u.name)).not.toContain('Requisitante');
    const managers = await agent.get('/api/v1/users?role=MANAGER').expect(200);
    expect(managers.body.items.map((u: { name: string }) => u.name)).toEqual(['Bruno Gerente']);
    const pending = await agent.get('/api/v1/users?status=PENDING').expect(200);
    expect(pending.body.total).toBe(1);
    const search = await agent.get('/api/v1/users?search=dora').expect(200);
    expect(search.body.items).toEqual([expect.objectContaining({ status: 'ARCHIVED' })]);
    const page = await agent.get('/api/v1/users?page=2&pageSize=2').expect(200);
    expect(page.body).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(page.body.items).toHaveLength(2);
    await agent.get('/api/v1/users?status=QUALQUER').expect(400);
  });

  it('H05: editar perfil e clientes revoga as sessões; requisitante não é editável aqui (404)', async () => {
    const { agent } = await adminAgent();
    const client = await createClient(prisma);
    const analyst = await createUser(prisma, { name: 'Ana' });
    const analystAgent = withCsrf(await login(app, analyst.email!));
    const res = await agent
      .patch(`/api/v1/users/${analyst.id}`)
      .send({ role: 'MANAGER', allClients: false, clientIds: [client.id], name: 'Ana Souza' })
      .expect(200);
    expect(res.body).toMatchObject({
      name: 'Ana Souza',
      role: 'MANAGER',
      allClients: false,
      clients: [{ id: client.id }],
    });
    await analystAgent.get('/api/v1/auth/me').expect(401);

    const detail = await agent.get(`/api/v1/users/${analyst.id}`).expect(200);
    expect(detail.body.role).toBe('MANAGER');
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    await agent.get(`/api/v1/users/${requester.id}`).expect(404);
    await agent.patch(`/api/v1/users/${requester.id}`).send({ name: 'X Y' }).expect(404);
    await agent.patch(`/api/v1/users/${analyst.id}`).send({ email: requester.email }).expect(409);
  });

  it('H05: arquivar revoga as sessões e impede o login; desarquivar volta a permitir', async () => {
    const { agent } = await adminAgent();
    const analyst = await createUser(prisma);
    const analystAgent = withCsrf(await login(app, analyst.email!));
    await agent.patch(`/api/v1/users/${analyst.id}`).send({ status: 'ARCHIVED' }).expect(200);
    await analystAgent.get('/api/v1/auth/me').expect(401);
    await analystAgent
      .post('/api/v1/auth/login')
      .send({ email: analyst.email, password: 'senha-de-teste-segura' })
      .expect(401);
    expect(
      await prisma.auditLog.count({ where: { action: 'user.archived', entityId: analyst.id } }),
    ).toBe(1);

    await agent.patch(`/api/v1/users/${analyst.id}`).send({ status: 'ACTIVE' }).expect(200);
    await login(app, analyst.email!);
  });

  it('H05: usuário que não ativou o convite não pode ser marcado como ativo', async () => {
    const { agent } = await adminAgent();
    const pending = await createUser(prisma, { status: 'PENDING', extra: { passwordHash: null } });
    const res = await agent
      .patch(`/api/v1/users/${pending.id}`)
      .send({ status: 'ACTIVE' })
      .expect(422);
    expect(res.body.code).toBe('USER_NOT_ACTIVATED');
  });

  it('H05: o único admin ativo não pode se inativar, arquivar nem mudar o próprio perfil', async () => {
    const { admin, agent } = await adminAgent();
    for (const change of [{ status: 'INACTIVE' }, { status: 'ARCHIVED' }, { role: 'MANAGER' }]) {
      const res = await agent.patch(`/api/v1/users/${admin.id}`).send(change).expect(422);
      expect(res.body.code).toBe('LAST_ADMIN');
    }
    // Com outro admin ativo, pode.
    await createUser(prisma, { role: 'ADMIN' });
    await agent.patch(`/api/v1/users/${admin.id}`).send({ role: 'MANAGER' }).expect(200);
  });

  it('H05: gerente e analista recebem 403; lista de clientes para o formulário', async () => {
    const { agent } = await adminAgent();
    await createClient(prisma, 'Ativo');
    const archived = await createClient(prisma, 'Arquivado');
    await prisma.client.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });
    const options = await agent.get('/api/v1/users/client-options').expect(200);
    expect(options.body.map((c: { name: string }) => c.name)).toEqual(['Ativo']);

    for (const role of ['MANAGER', 'ANALYST'] as const) {
      const user = await createUser(prisma, { role });
      const other = withCsrf(await login(app, user.email!));
      await other.get('/api/v1/users').expect(403);
      await other
        .post('/api/v1/users')
        .send({ name: 'X Y', email: 'x@osiris.test', role: 'ADMIN' })
        .expect(403);
      await other.patch(`/api/v1/users/${user.id}`).send({ role: 'ADMIN' }).expect(403);
      await other.get('/api/v1/users/client-options').expect(403);
    }
  });
});
