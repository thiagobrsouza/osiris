import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

describe('H09–H12: chamados do requisitante', () => {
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

  async function requesterOf(clientId: string) {
    return loginAs(app, prisma, { role: 'REQUESTER', clientId });
  }
  const statusByName = (name: string) => prisma.ticketStatus.findFirstOrThrow({ where: { name } });

  it('H09: abre chamado "Aberto" com protocolo INC-n, vinculado ao cliente; validação por campo', async () => {
    const client = await createClient(prisma);
    const { user, agent } = await requesterOf(client.id);

    const res = await agent
      .post('/api/v1/portal/tickets')
      .send({
        subject: 'Impressora parada',
        description: 'Não imprime desde ontem.',
        priority: 'HIGH',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      protocol: `INC-${res.body.number}`,
      status: { name: 'Aberto', category: 'OPEN' },
      priority: 'HIGH',
      client: { id: client.id },
      requester: { id: user.id },
      assignee: null,
      resolution: { running: true },
    });

    const invalid = await agent
      .post('/api/v1/portal/tickets')
      .send({ subject: '', description: '', priority: 'CRITICAL' })
      .expect(400);
    expect(invalid.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'description',
      'priority',
      'subject',
    ]);
    await agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'x'.repeat(201), description: 'a' })
      .expect(400);
    expect(await prisma.ticket.count()).toBe(1);
  });

  it('H10: lista só os próprios (com filtro, busca e totais); de outra pessoa responde 404', async () => {
    const client = await createClient(prisma);
    const other = await createClient(prisma);
    const me = await requesterOf(client.id);
    const colleague = await requesterOf(client.id);
    const stranger = await requesterOf(other.id);

    const mine = await me.agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'VPN caiu', description: 'a' })
      .expect(201);
    await me.agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Teclado', description: 'b' })
      .expect(201);
    const theirs = await colleague.agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Do colega', description: 'c' })
      .expect(201);
    await stranger.agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'De fora', description: 'd' })
      .expect(201);
    const waiting = await statusByName('Aguardando retorno');
    await prisma.ticket.update({ where: { id: mine.body.id }, data: { statusId: waiting.id } });

    const list = await me.agent.get('/api/v1/portal/tickets').expect(200);
    expect(list.body.items.map((t: { subject: string }) => t.subject).sort()).toEqual([
      'Teclado',
      'VPN caiu',
    ]);
    expect(list.body.totals).toEqual({ active: 2, waiting: 1, resolved: 0 });
    const filtered = await me.agent
      .get('/api/v1/portal/tickets?category=WAITING_REQUESTER')
      .expect(200);
    expect(filtered.body.items.map((t: { id: string }) => t.id)).toEqual([mine.body.id]);
    const byProtocol = await me.agent
      .get(`/api/v1/portal/tickets?search=${mine.body.protocol}`)
      .expect(200);
    expect(byProtocol.body.total).toBe(1);
    expect((await me.agent.get('/api/v1/portal/tickets?search=vpn').expect(200)).body.total).toBe(
      1,
    );

    await me.agent.get(`/api/v1/portal/tickets/${theirs.body.id}`).expect(404);
    await stranger.agent.get(`/api/v1/portal/tickets/${mine.body.id}`).expect(404);
    await stranger.agent
      .post(`/api/v1/portal/tickets/${mine.body.id}/replies`)
      .send({ body: 'x' })
      .expect(404);
    await stranger.agent.post(`/api/v1/portal/tickets/${mine.body.id}/close`).expect(404);

    // Analista não usa o portal.
    const analyst = await loginAs(app, prisma, { role: 'ANALYST' });
    await analyst.agent.get('/api/v1/portal/tickets').expect(403);
  });

  it('H10/H11: detalhe sem notas internas; resposta volta "Aguardando retorno" para "Em atendimento"', async () => {
    const client = await createClient(prisma);
    const { user, agent } = await requesterOf(client.id);
    const analyst = await createUser(prisma, { role: 'ANALYST' });
    const created = await agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Wi-Fi', description: 'Sem sinal' })
      .expect(201);
    const id = created.body.id;
    const waiting = await statusByName('Aguardando retorno');
    await prisma.ticket.update({
      where: { id },
      data: { statusId: waiting.id, assigneeId: analyst.id },
    });
    await prisma.ticketEvent.createMany({
      data: [
        { ticketId: id, authorId: analyst.id, type: 'REPLY', body: 'Pode reiniciar o roteador?' },
        { ticketId: id, authorId: analyst.id, type: 'NOTE', body: 'Cliente difícil, cuidado' },
      ],
    });

    const detail = await agent.get(`/api/v1/portal/tickets/${id}`).expect(200);
    expect(detail.body.events.map((e: { body: string }) => e.body)).toEqual([
      'Pode reiniciar o roteador?',
    ]);
    expect(JSON.stringify(detail.body)).not.toContain('Cliente difícil');

    const replied = await agent
      .post(`/api/v1/portal/tickets/${id}/replies`)
      .send({ body: 'Reiniciei e voltou.' })
      .expect(201);
    expect(replied.body.status.name).toBe('Em atendimento');
    expect(replied.body.version).toBe(2);
    expect(replied.body.events.at(-1)).toMatchObject({
      type: 'REPLY',
      body: 'Reiniciei e voltou.',
      author: { id: user.id },
    });
    const change = await prisma.ticketEvent.findFirstOrThrow({
      where: { ticketId: id, type: 'CHANGE' },
    });
    expect(change.changes).toEqual([
      { field: 'status', from: 'Aguardando retorno', to: 'Em atendimento' },
    ]);
  });

  it('H12: fecha (calcula o tempo), não responde fechado, reabre em até 7 dias; depois 422', async () => {
    const client = await createClient(prisma);
    const { agent } = await requesterOf(client.id);
    const created = await agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Mouse', description: 'a' })
      .expect(201);
    const id = created.body.id;
    await prisma.ticket.update({
      where: { id },
      data: { openPeriodStartedAt: new Date(Date.now() - 3_600_000) },
    });

    const closed = await agent.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    expect(closed.body).toMatchObject({
      status: { name: 'Fechado', category: 'CLOSED' },
      canReopen: true,
    });
    expect(closed.body.resolution.running).toBe(false);
    expect(closed.body.resolution.seconds).toBeGreaterThanOrEqual(3600);
    await agent.post(`/api/v1/portal/tickets/${id}/close`).expect(422);
    expect(
      (await agent.post(`/api/v1/portal/tickets/${id}/replies`).send({ body: 'oi' }).expect(422))
        .body.code,
    ).toBe('TICKET_CLOSED');

    await agent.post(`/api/v1/portal/tickets/${id}/reopen`).send({ reason: '' }).expect(400);
    const reopened = await agent
      .post(`/api/v1/portal/tickets/${id}/reopen`)
      .send({ reason: 'Voltou a falhar' })
      .expect(200);
    expect(reopened.body).toMatchObject({
      status: { name: 'Aberto' },
      closedAt: null,
      canReopen: false,
    });
    expect(reopened.body.resolution.running).toBe(true);
    expect(reopened.body.events.at(-1).body).toBe('Chamado reaberto. Motivo: Voltou a falhar');
    await agent.post(`/api/v1/portal/tickets/${id}/reopen`).send({ reason: 'x' }).expect(422);

    await agent.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    await prisma.ticket.update({
      where: { id },
      data: { closedAt: new Date(Date.now() - 8 * 86_400_000) },
    });
    const late = await agent.get(`/api/v1/portal/tickets/${id}`).expect(200);
    expect(late.body.canReopen).toBe(false);
    const expired = await agent
      .post(`/api/v1/portal/tickets/${id}/reopen`)
      .send({ reason: 'De novo' })
      .expect(422);
    expect(expired.body).toMatchObject({ code: 'REOPEN_EXPIRED' });
    expect(expired.body.message).toContain('Abra um novo chamado');
  });
});
