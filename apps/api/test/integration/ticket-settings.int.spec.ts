import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

describe('H18: configurar fluxo de chamados', () => {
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

  const byName = (name: string) => prisma.ticketStatus.findFirstOrThrow({ where: { name } });

  it('mostra o padrão (1, 2 e 7 dias) com os status resolvidos e salva alterações', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const [working, waiting, noAnswer] = await Promise.all([
      byName('Em atendimento'),
      byName('Aguardando retorno'),
      byName('Encerrado sem resposta'),
    ]);
    const flow = await agent.get('/api/v1/settings/ticket-flow').expect(200);
    expect(flow.body).toEqual({
      reopenDays: 7,
      firstTransition: { days: 1, statusId: working.id },
      noResponse: { days: 2, statusId: waiting.id },
      autoClose: { days: 7, statusId: noAnswer.id, notifyRequester: true },
    });

    const triage = await agent
      .post('/api/v1/settings/ticket-statuses')
      .send({ name: 'Em triagem', color: '#0F766E', category: 'IN_PROGRESS' })
      .expect(201);
    const saved = await agent
      .put('/api/v1/settings/ticket-flow')
      .send({
        ...flow.body,
        reopenDays: 10,
        firstTransition: { days: 2, statusId: triage.body.id },
        autoClose: { ...flow.body.autoClose, days: 9, notifyRequester: false },
      })
      .expect(200);
    expect(saved.body).toMatchObject({
      reopenDays: 10,
      firstTransition: { days: 2, statusId: triage.body.id },
      autoClose: { days: 9, notifyRequester: false },
    });
    expect(await prisma.auditLog.count({ where: { action: 'settings.ticketFlow.updated' } })).toBe(
      1,
    );
  });

  it('recusa dias ≤ 0 ou não inteiros, encerramento antes da cobrança e status da etapa errada', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    const flow = (await agent.get('/api/v1/settings/ticket-flow').expect(200)).body;
    const zero = await agent
      .put('/api/v1/settings/ticket-flow')
      .send({ ...flow, firstTransition: { days: 0, statusId: null } })
      .expect(400);
    expect(zero.body.fields[0]).toMatchObject({ field: 'firstTransition.days' });
    await agent
      .put('/api/v1/settings/ticket-flow')
      .send({ ...flow, noResponse: { days: 1.5, statusId: null } })
      .expect(400);
    const order = await agent
      .put('/api/v1/settings/ticket-flow')
      .send({ ...flow, autoClose: { ...flow.autoClose, days: 2 } })
      .expect(422);
    expect(order.body.fields[0].field).toBe('autoClose.days');
    const wrong = await agent
      .put('/api/v1/settings/ticket-flow')
      .send({ ...flow, noResponse: { days: 2, statusId: flow.autoClose.statusId } })
      .expect(422);
    expect(wrong.body.fields[0].field).toBe('noResponse.statusId');
    expect((await agent.get('/api/v1/settings/ticket-flow').expect(200)).body).toEqual(flow);
  });

  it('status: cria, edita, "Aberto" é fixo, em uso só desativa, no fluxo não sai', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });
    const created = await agent
      .post('/api/v1/settings/ticket-statuses')
      .send({ name: 'Pendente fornecedor', color: '#B45309', category: 'WAITING_REQUESTER' })
      .expect(201);
    expect(created.body).toMatchObject({ position: 7, active: true, system: false });
    expect(
      (
        await agent
          .post('/api/v1/settings/ticket-statuses')
          .send({ name: 'pendente FORNECEDOR', color: '#B45309', category: 'CLOSED' })
          .expect(409)
      ).body.fields[0].field,
    ).toBe('name');
    await agent
      .post('/api/v1/settings/ticket-statuses')
      .send({ name: 'Outro inicial', color: '#000000', category: 'OPEN' })
      .expect(400);
    await agent
      .patch(`/api/v1/settings/ticket-statuses/${created.body.id}`)
      .send({ name: 'Aguardando fornecedor', color: '#123456' })
      .expect(200);

    const open = await byName('Aberto');
    expect(
      (
        await agent
          .patch(`/api/v1/settings/ticket-statuses/${open.id}`)
          .send({ name: 'Novo' })
          .expect(422)
      ).body.code,
    ).toBe('STATUS_SYSTEM');
    await agent
      .patch(`/api/v1/settings/ticket-statuses/${open.id}`)
      .send({ color: '#111111' })
      .expect(200);
    await agent.delete(`/api/v1/settings/ticket-statuses/${open.id}`).expect(422);

    // Em uso por chamado: só desativa.
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    await prisma.ticket.create({
      data: {
        clientId: client.id,
        requesterId: requester.id,
        statusId: created.body.id,
        subject: 's',
        description: 'd',
      },
    });
    expect(
      (await agent.delete(`/api/v1/settings/ticket-statuses/${created.body.id}`).expect(422)).body
        .code,
    ).toBe('STATUS_IN_USE');
    await agent
      .patch(`/api/v1/settings/ticket-statuses/${created.body.id}`)
      .send({ active: false })
      .expect(200);

    // No fluxo: não desativa nem exclui.
    const waiting = await byName('Aguardando retorno');
    expect(
      (
        await agent
          .patch(`/api/v1/settings/ticket-statuses/${waiting.id}`)
          .send({ active: false })
          .expect(422)
      ).body.code,
    ).toBe('STATUS_IN_FLOW');

    // Sem uso: exclui.
    const resolvedExtra = await agent
      .post('/api/v1/settings/ticket-statuses')
      .send({ name: 'Validado', color: '#0F766E', category: 'RESOLVED' })
      .expect(201);
    await agent.delete(`/api/v1/settings/ticket-statuses/${resolvedExtra.body.id}`).expect(204);
    // Último ativo da categoria: não sai.
    const resolved = await byName('Resolvido');
    expect(
      (await agent.delete(`/api/v1/settings/ticket-statuses/${resolved.id}`).expect(422)).body.code,
    ).toBe('STATUS_LAST_OF_CATEGORY');

    const list = await agent.get('/api/v1/settings/ticket-statuses').expect(200);
    expect(
      list.body.find((s: { name: string }) => s.name === 'Aguardando fornecedor'),
    ).toMatchObject({ active: false, ticketCount: 1 });
  });

  it('analista e requisitante recebem 403', async () => {
    const client = await createClient(prisma);
    for (const options of [
      { role: 'ANALYST' },
      { role: 'REQUESTER', clientId: client.id },
    ] as const) {
      const { agent } = await loginAs(app, prisma, options);
      await agent.get('/api/v1/settings/ticket-flow').expect(403);
      await agent
        .post('/api/v1/settings/ticket-statuses')
        .send({ name: 'X', color: '#000000', category: 'CLOSED' })
        .expect(403);
    }
  });
});
