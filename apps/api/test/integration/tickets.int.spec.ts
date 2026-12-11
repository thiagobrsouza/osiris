import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

describe('H14–H15: chamados do analista', () => {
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

  /** Analista associado só ao cliente `mine`; `other` fica fora do escopo. */
  async function setup() {
    const mine = await createClient(prisma);
    const other = await createClient(prisma);
    const requester = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: mine.id,
      name: 'Beatriz',
    });
    const outsider = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const analyst = await loginAs(app, prisma, {
      role: 'ANALYST',
      name: 'Rafael',
      allClients: false,
      extra: { clients: { create: { clientId: mine.id } } },
    });
    return { mine, other, requester, outsider, analyst };
  }

  const status = (name: string) => prisma.ticketStatus.findFirstOrThrow({ where: { name } });

  it('H14: fila só dos clientes associados, com filtros, busca, ordenação e totais; fora do escopo 404', async () => {
    const { mine, other, requester, outsider, analyst } = await setup();
    const open = await status('Aberto');
    const working = await status('Em atendimento');
    const waiting = await status('Aguardando retorno');
    const base = { clientId: mine.id, requesterId: requester.id, description: 'x' };
    const a = await prisma.ticket.create({
      data: { ...base, subject: 'Servidor fora', statusId: open.id, priority: 'CRITICAL' },
    });
    await prisma.ticket.create({
      data: {
        ...base,
        subject: 'Impressora',
        statusId: working.id,
        assigneeId: analyst.user.id,
        priority: 'LOW',
      },
    });
    await prisma.ticket.create({ data: { ...base, subject: 'Senha', statusId: waiting.id } });
    const hidden = await prisma.ticket.create({
      data: {
        clientId: other.id,
        requesterId: outsider.id,
        description: 'x',
        subject: 'De outro cliente',
        statusId: open.id,
      },
    });

    const list = await analyst.agent.get('/api/v1/tickets').expect(200);
    expect(list.body.total).toBe(3);
    expect(list.body.totals).toEqual({ queue: 3, inProgress: 1, waiting: 1 });
    expect(JSON.stringify(list.body)).not.toContain('De outro cliente');

    const q = (query: string) =>
      analyst.agent
        .get(`/api/v1/tickets?${query}`)
        .expect(200)
        .then((r) => r.body.items.map((t: { subject: string }) => t.subject));
    expect(await q('assigned=me')).toEqual(['Impressora']);
    expect((await q('assigned=none')).sort()).toEqual(['Senha', 'Servidor fora']);
    expect(await q('priority=CRITICAL')).toEqual(['Servidor fora']);
    expect(await q('category=WAITING_REQUESTER')).toEqual(['Senha']);
    expect(await q(`statusId=${working.id}`)).toEqual(['Impressora']);
    expect(await q(`search=INC-${a.number}`)).toEqual(['Servidor fora']);
    expect(await q('sort=priority&order=desc')).toEqual(['Servidor fora', 'Senha', 'Impressora']);
    expect(await q(`clientId=${other.id}`)).toEqual([]);

    await analyst.agent.get(`/api/v1/tickets/${hidden.id}`).expect(404);
    await analyst.agent
      .patch(`/api/v1/tickets/${hidden.id}`)
      .send({ version: 1, subject: 'x' })
      .expect(404);
    await analyst.agent
      .post(`/api/v1/tickets/${hidden.id}/events`)
      .send({ type: 'NOTE', body: 'x' })
      .expect(404);
    await analyst.agent.delete(`/api/v1/tickets/${hidden.id}`).expect(404);

    // Requisitante não acessa a fila interna.
    const req = await loginAs(app, prisma, { role: 'REQUESTER', clientId: mine.id });
    await req.agent.get('/api/v1/tickets').expect(403);
  });

  it('H14: abre em nome do requisitante (pode ser "Crítica"), só com requisitante e analista do cliente', async () => {
    const { mine, other, requester, outsider, analyst } = await setup();
    const res = await analyst.agent
      .post('/api/v1/tickets')
      .send({
        clientId: mine.id,
        requesterId: requester.id,
        subject: 'Link caiu',
        description: 'Sem internet',
        priority: 'CRITICAL',
        assigneeId: analyst.user.id,
      })
      .expect(201);
    expect(res.body).toMatchObject({
      status: { name: 'Aberto' },
      priority: 'CRITICAL',
      requester: { name: 'Beatriz' },
      assignee: { id: analyst.user.id },
    });

    const bad = await analyst.agent
      .post('/api/v1/tickets')
      .send({ clientId: mine.id, requesterId: outsider.id, subject: 'x', description: 'y' })
      .expect(422);
    expect(bad.body.fields[0].field).toBe('requesterId');
    await analyst.agent
      .post('/api/v1/tickets')
      .send({ clientId: other.id, requesterId: outsider.id, subject: 'x', description: 'y' })
      .expect(404);

    const stranger = await createUser(prisma, { role: 'ANALYST', allClients: false });
    const noAccess = await analyst.agent
      .post('/api/v1/tickets')
      .send({
        clientId: mine.id,
        requesterId: requester.id,
        subject: 'x',
        description: 'y',
        assigneeId: stranger.id,
      })
      .expect(422);
    expect(noAccess.body.fields[0].field).toBe('assigneeId');

    const options = await analyst.agent
      .get(`/api/v1/tickets/assignee-options?clientId=${mine.id}`)
      .expect(200);
    const names = options.body.map((o: { id: string }) => o.id);
    expect(names).toContain(analyst.user.id);
    expect(names).not.toContain(stranger.id);
    expect(names).not.toContain(requester.id);
    await analyst.agent.get(`/api/v1/tickets/assignee-options?clientId=${other.id}`).expect(404);
    expect((await analyst.agent.get('/api/v1/ticket-statuses').expect(200)).body).toHaveLength(6);
  });

  it('H15: altera com histórico de → para; conflito de versão 409; resolver congela o tempo', async () => {
    const { mine, requester, analyst } = await setup();
    const colleague = await createUser(prisma, {
      role: 'ANALYST',
      name: 'Marina',
      allClients: true,
    });
    const other = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: mine.id,
      name: 'Carlos',
    });
    const created = await analyst.agent
      .post('/api/v1/tickets')
      .send({ clientId: mine.id, requesterId: requester.id, subject: 'Lento', description: 'x' })
      .expect(201);
    const id = created.body.id;
    const working = await status('Em atendimento');

    const updated = await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({
        version: 1,
        subject: 'ERP lento',
        priority: 'HIGH',
        statusId: working.id,
        assigneeId: colleague.id,
        requesterId: other.id,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      version: 2,
      subject: 'ERP lento',
      priority: 'HIGH',
      status: { name: 'Em atendimento' },
      assignee: { name: 'Marina' },
      requester: { name: 'Carlos' },
    });
    const change = updated.body.events.find((e: { type: string }) => e.type === 'CHANGE');
    expect(change).toMatchObject({ author: { id: analyst.user.id } });
    expect(change.changes).toEqual(
      expect.arrayContaining([
        { field: 'subject', from: 'Lento', to: 'ERP lento' },
        { field: 'priority', from: 'MEDIUM', to: 'HIGH' },
        { field: 'status', from: 'Aberto', to: 'Em atendimento' },
        { field: 'assignee', from: null, to: 'Marina' },
        { field: 'requester', from: 'Beatriz', to: 'Carlos' },
      ]),
    );

    // Outro analista salvou antes: a versão 1 está velha.
    const conflict = await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: 1, subject: 'Velho' })
      .expect(409);
    expect(conflict.body.code).toBe('VERSION_CONFLICT');
    expect((await prisma.ticket.findUniqueOrThrow({ where: { id } })).subject).toBe('ERP lento');

    await prisma.ticket.update({
      where: { id },
      data: { openPeriodStartedAt: new Date(Date.now() - 7_200_000) },
    });
    const resolved = await status('Resolvido');
    const done = await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: 2, statusId: resolved.id })
      .expect(200);
    expect(done.body.resolution.running).toBe(false);
    expect(done.body.resolution.seconds).toBeGreaterThanOrEqual(7200);
    expect(done.body.resolvedAt).not.toBeNull();

    // Sem mudanças reais: nada registrado, versão mantida.
    const same = await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: 3, subject: 'ERP lento' })
      .expect(200);
    expect(same.body.version).toBe(3);
  });

  it('H15: resposta pública e nota interna; nota não aparece para o requisitante', async () => {
    const { mine, requester, analyst } = await setup();
    const created = await analyst.agent
      .post('/api/v1/tickets')
      .send({ clientId: mine.id, requesterId: requester.id, subject: 'VPN', description: 'x' })
      .expect(201);
    const id = created.body.id;
    await analyst.agent
      .post(`/api/v1/tickets/${id}/events`)
      .send({ type: 'REPLY', body: 'Pode testar agora?' })
      .expect(201);
    const detail = await analyst.agent
      .post(`/api/v1/tickets/${id}/events`)
      .send({ type: 'NOTE', body: 'Firewall reiniciado' })
      .expect(201);
    expect(detail.body.events.map((e: { type: string; body: string }) => [e.type, e.body])).toEqual(
      [
        ['REPLY', 'Pode testar agora?'],
        ['NOTE', 'Firewall reiniciado'],
      ],
    );
    await analyst.agent
      .post(`/api/v1/tickets/${id}/events`)
      .send({ type: 'CHANGE', body: 'x' })
      .expect(400);

    const portal = withCsrf(await login(app, requester.email!));
    const seen = await portal.get(`/api/v1/portal/tickets/${id}`).expect(200);
    expect(seen.body.events.map((e: { body: string }) => e.body)).toEqual(['Pode testar agora?']);
  });

  it('H15: exclusão remove o histórico e é auditada', async () => {
    const { mine, requester, analyst } = await setup();
    const created = await analyst.agent
      .post('/api/v1/tickets')
      .send({ clientId: mine.id, requesterId: requester.id, subject: 'Apagar', description: 'x' })
      .expect(201);
    await analyst.agent
      .post(`/api/v1/tickets/${created.body.id}/events`)
      .send({ type: 'NOTE', body: 'n' })
      .expect(201);
    await analyst.agent.delete(`/api/v1/tickets/${created.body.id}`).expect(204);
    expect(await prisma.ticket.count()).toBe(0);
    expect(await prisma.ticketEvent.count()).toBe(0);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'ticket.deleted' } });
    expect(audit).toMatchObject({
      actorId: analyst.user.id,
      entityId: created.body.id,
      summary: { protocol: created.body.protocol },
    });
  });

  it('H16: reaberto e resolvido de novo soma os períodos (detalhe e lista)', async () => {
    const { mine, requester, analyst } = await setup();
    const portal = withCsrf(await login(app, requester.email!));
    const created = await portal
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Lento', description: 'x' })
      .expect(201);
    const id = created.body.id;
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

    await prisma.ticket.update({ where: { id }, data: { openPeriodStartedAt: hoursAgo(1) } });
    await portal.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    await portal.post(`/api/v1/portal/tickets/${id}/reopen`).send({ reason: 'Voltou' }).expect(200);
    await prisma.ticket.update({ where: { id }, data: { openPeriodStartedAt: hoursAgo(2) } });

    const running = await analyst.agent.get(`/api/v1/tickets/${id}`).expect(200);
    expect(running.body.resolution.running).toBe(true);
    expect(running.body.resolution.seconds).toBeGreaterThanOrEqual(3 * 3600 - 5);

    const resolved = await status('Resolvido');
    await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: running.body.version, statusId: resolved.id })
      .expect(200);
    const list = await analyst.agent.get('/api/v1/tickets').expect(200);
    const item = list.body.items.find((t: { id: string }) => t.id === id);
    expect(item.resolution.running).toBe(false);
    expect(item.resolution.seconds).toBeGreaterThanOrEqual(3 * 3600 - 5);
    expect(item.resolution.seconds).toBeLessThan(3 * 3600 + 60);
    expect(mine.id).toBe(item.client.id);
  });
});
