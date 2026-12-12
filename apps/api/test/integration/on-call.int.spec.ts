import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

const HOUR = 3_600_000;
const iso = (offsetHours: number) => new Date(Date.now() + offsetHours * HOUR).toISOString();

describe('H29: painel de plantão', () => {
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

  it('gerente monta a escala; o painel mostra quem está de plantão agora', async () => {
    const mariana = await createUser(prisma, { role: 'ANALYST', name: 'Mariana' });
    await prisma.user.update({ where: { id: mariana.id }, data: { phone: '(11) 98888-0000' } });
    const rafael = await createUser(prisma, { role: 'ANALYST', name: 'Rafael' });
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });

    const options = (await agent.get('/api/v1/on-call/member-options').expect(200)).body;
    expect(options.map((o: { name: string }) => o.name)).toEqual(
      expect.arrayContaining(['Mariana', 'Rafael']),
    );

    const now = (
      await agent
        .post('/api/v1/on-call')
        .send({
          startsAt: iso(-2),
          endsAt: iso(10),
          memberIds: [mariana.id, rafael.id, mariana.id],
          notes: 'Celular do plantão: ramal 200',
        })
        .expect(201)
    ).body;
    expect(now.members.map((m: { name: string }) => m.name)).toEqual(['Mariana', 'Rafael']);
    const later = (
      await agent
        .post('/api/v1/on-call')
        .send({ startsAt: iso(24), endsAt: iso(36), memberIds: [rafael.id] })
        .expect(201)
    ).body;
    await agent
      .post('/api/v1/on-call')
      .send({ startsAt: iso(-48), endsAt: iso(-36), memberIds: [rafael.id] })
      .expect(201);

    // Analista consulta o painel (não edita).
    const analyst = await loginAs(app, prisma, { role: 'ANALYST' });
    const panel = (await analyst.agent.get('/api/v1/on-call').expect(200)).body;
    expect(panel.now).toHaveLength(1);
    expect(panel.now[0]).toMatchObject({
      id: now.id,
      notes: 'Celular do plantão: ramal 200',
      members: [
        expect.objectContaining({ name: 'Mariana', phone: '(11) 98888-0000' }),
        expect.objectContaining({ name: 'Rafael' }),
      ],
    });
    expect(panel.items).toHaveLength(3);
    await analyst.agent
      .post('/api/v1/on-call')
      .send({ startsAt: iso(1), endsAt: iso(2), memberIds: [rafael.id] })
      .expect(403);

    // Editar troca os analistas; excluir remove.
    const edited = (
      await agent
        .put(`/api/v1/on-call/${later.id}`)
        .send({ startsAt: iso(24), endsAt: iso(40), memberIds: [mariana.id], notes: '' })
        .expect(200)
    ).body;
    expect(edited).toMatchObject({
      notes: null,
      members: [expect.objectContaining({ name: 'Mariana' })],
    });
    await agent.delete(`/api/v1/on-call/${later.id}`).expect(204);
    await agent.delete(`/api/v1/on-call/${later.id}`).expect(404);
    expect(await prisma.auditLog.count({ where: { entity: 'OnCallShift' } })).toBe(5);
  });

  it('valida janela, analistas e perfil', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const inactive = await createUser(prisma, { role: 'ANALYST', status: 'INACTIVE' });
    const analyst = await createUser(prisma, { role: 'ANALYST' });
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });

    const inverted = await agent
      .post('/api/v1/on-call')
      .send({ startsAt: iso(5), endsAt: iso(1), memberIds: [analyst.id] })
      .expect(400);
    expect(inverted.body.fields).toEqual([
      { field: 'endsAt', message: 'O fim precisa ser depois do início.' },
    ]);
    const long = await agent
      .post('/api/v1/on-call')
      .send({ startsAt: iso(0), endsAt: iso(97), memberIds: [analyst.id] })
      .expect(400);
    expect(long.body.fields[0].message).toBe('Um plantão dura no máximo 96 horas.');
    await agent
      .post('/api/v1/on-call')
      .send({ startsAt: iso(0), endsAt: iso(1), memberIds: [] })
      .expect(400);
    for (const id of [requester.id, inactive.id]) {
      const res = await agent
        .post('/api/v1/on-call')
        .send({ startsAt: iso(0), endsAt: iso(1), memberIds: [analyst.id, id] })
        .expect(422);
      expect(res.body.fields).toEqual([
        { field: 'memberIds', message: 'Escolha só usuários internos ativos.' },
      ]);
    }
    const portal = await loginAs(app, prisma, { role: 'REQUESTER', clientId: client.id });
    await portal.agent.get('/api/v1/on-call').expect(403);
  });
});
