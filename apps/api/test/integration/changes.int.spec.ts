import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

describe('H27: GMUD', () => {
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

  async function setup() {
    const client = await createClient(prisma, 'Vida Plena');
    const other = await createClient(prisma, 'Horizonte');
    const { agent, user } = await loginAs(app, prisma, {
      role: 'ANALYST',
      allClients: false,
      name: 'Marina',
    });
    await prisma.userClient.create({ data: { userId: user.id, clientId: client.id } });
    const requester = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Felipe',
      email: 'felipe@vida.test',
    });
    const status = await prisma.ticketStatus.findFirstOrThrow({ where: { category: 'OPEN' } });
    const ticket = (clientId: string, requesterId: string) =>
      prisma.ticket.create({
        data: { clientId, requesterId, statusId: status.id, subject: 'Firewall', description: 'x' },
      });
    const myTicket = await ticket(client.id, requester.id);
    const otherRequester = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const foreignTicket = await ticket(other.id, otherRequester.id);
    const base = {
      title: 'Migração de regras no firewall',
      clientId: client.id,
      ownerId: user.id,
      startsAt: '2027-01-09T22:00:00-03:00',
      endsAt: '2027-01-09T23:30:00-03:00',
      risk: 'HIGH',
      description: 'Aplicar regras novas. Retorno: restaurar backup da configuração.',
    };
    return { client, other, agent, user, requester, myTicket, foreignTicket, base };
  }

  const linkToken = (text: string) => /token=([^\s&]+)/.exec(text)![1]!;

  it('cria GMUD-n Planejada, valida janela, cliente e chamados; executa sem aprovação; histórico e totais', async () => {
    const { agent, base, myTicket, foreignTicket, other } = await setup();
    const bad = await agent
      .post('/api/v1/changes')
      .send({ ...base, endsAt: base.startsAt })
      .expect(400);
    expect(bad.body.fields[0].field).toBe('endsAt');
    await agent
      .post('/api/v1/changes')
      .send({ ...base, clientId: other.id })
      .expect(422);
    const foreign = await agent
      .post('/api/v1/changes')
      .send({ ...base, ticketIds: [foreignTicket.id] })
      .expect(422);
    expect(foreign.body.fields[0].field).toBe('ticketIds');

    const created = (
      await agent
        .post('/api/v1/changes')
        .send({ ...base, ticketIds: [myTicket.id] })
        .expect(201)
    ).body;
    expect(created.code).toMatch(/^GMUD-\d+$/);
    expect(created).toMatchObject({
      status: 'PLANNED',
      approvalRequired: false,
      risk: 'HIGH',
      ticketCount: 1,
    });
    expect(created.tickets[0].protocol).toBe(`INC-${myTicket.number}`);
    expect(created.can).toEqual({
      edit: true,
      requestApproval: true,
      registerApproval: false,
      execute: true,
      cancel: true,
    });
    expect(mailer.sent).toHaveLength(0);

    const edited = (
      await agent
        .patch(`/api/v1/changes/${created.id}`)
        .send({ risk: 'CRITICAL', endsAt: '2027-01-10T01:00:00-03:00' })
        .expect(200)
    ).body;
    expect(edited.events.at(-1)).toMatchObject({
      action: 'updated',
      body: 'fim, risco',
      author: 'Marina',
    });

    const list = (
      await agent
        .get('/api/v1/changes?risk=CRITICAL&search=gmud-' + created.code.slice(5))
        .expect(200)
    ).body;
    expect(list.total).toBe(1);
    expect(list.totals).toEqual({ scheduled: 1, awaitingApproval: 0, ready: 1, highRisk: 1 });

    const executed = (
      await agent.post(`/api/v1/changes/${created.id}/execute`).send({}).expect(200)
    ).body;
    expect(executed.status).toBe('EXECUTED');
    expect(executed.events.map((e: { action: string }) => e.action)).toEqual([
      'created',
      'updated',
      'executed',
    ]);
    const locked = await agent
      .patch(`/api/v1/changes/${created.id}`)
      .send({ title: 'Outro título' })
      .expect(422);
    expect(locked.body.code).toBe('CHANGE_LOCKED');
    await agent.post(`/api/v1/changes/${created.id}/cancel`).send({}).expect(422);
  });

  it('aprovação pelo link: e-mail ao requisitante, link de uso único; não executa antes de aprovar', async () => {
    const { agent, base, requester } = await setup();
    const created = (
      await agent
        .post('/api/v1/changes')
        .send({ ...base, approverId: requester.id })
        .expect(201)
    ).body;
    expect(created).toMatchObject({
      status: 'AWAITING_APPROVAL',
      approvalRequired: true,
      approver: { name: 'Felipe' },
    });

    const email = mailer.lastTo('felipe@vida.test')!;
    expect(email.subject).toBe(
      `[${created.code}] Aprovação solicitada: Migração de regras no firewall`,
    );
    expect(email.text).toContain('09/01/2027, 22:00 às 23:30');
    const token = decodeURIComponent(linkToken(email.text));
    expect(await prisma.change.count({ where: { approvalTokenHash: token } })).toBe(0);

    const pending = await agent.post(`/api/v1/changes/${created.id}/execute`).send({}).expect(422);
    expect(pending.body.code).toBe('APPROVAL_PENDING');

    const check = (
      await request(app.getHttpServer())
        .post('/api/v1/change-approval/check')
        .send({ token })
        .expect(200)
    ).body;
    expect(check).toMatchObject({ code: created.code, title: base.title, events: [], tickets: [] });
    await request(app.getHttpServer())
      .post('/api/v1/change-approval/decision')
      .send({ token, decision: 'approve' })
      .expect(204);
    const again = await request(app.getHttpServer())
      .post('/api/v1/change-approval/decision')
      .send({ token, decision: 'approve' })
      .expect(422);
    expect(again.body.code).toBe('APPROVAL_LINK_INVALID');

    const detail = (await agent.get(`/api/v1/changes/${created.id}`).expect(200)).body;
    expect(detail.status).toBe('APPROVED');
    expect(detail.events.at(-1)).toMatchObject({
      action: 'approved',
      body: 'Aprovada por Felipe pelo link do e-mail',
      author: 'Felipe',
    });
    await agent.post(`/api/v1/changes/${created.id}/execute`).send({}).expect(200);
  });

  it('recusa no portal volta para Planejada com motivo; nova solicitação; analista registra aprovação', async () => {
    const { agent, base, requester } = await setup();
    const created = (await agent.post('/api/v1/changes').send(base).expect(201)).body;
    await agent
      .post(`/api/v1/changes/${created.id}/request-approval`)
      .send({ approverId: requester.id })
      .expect(200);
    const firstToken = decodeURIComponent(linkToken(mailer.lastTo('felipe@vida.test')!.text));

    const portal = withCsrf(await login(app, 'felipe@vida.test'));
    const mine = (await portal.get('/api/v1/portal/changes').expect(200)).body;
    expect(mine.map((c: { id: string }) => c.id)).toEqual([created.id]);
    expect(mine[0].events).toEqual([]);
    const noReason = await portal
      .post(`/api/v1/portal/changes/${created.id}/decision`)
      .send({ decision: 'reject' })
      .expect(400);
    expect(noReason.body.fields[0].field).toBe('reason');
    await portal
      .post(`/api/v1/portal/changes/${created.id}/decision`)
      .send({ decision: 'reject', reason: 'Janela coincide com o fechamento do mês' })
      .expect(204);
    await portal
      .post(`/api/v1/portal/changes/${created.id}/decision`)
      .send({ decision: 'approve' })
      .expect(422);
    expect((await portal.get('/api/v1/portal/changes').expect(200)).body).toEqual([]);
    // O link antigo morreu com a resposta pelo portal.
    await request(app.getHttpServer())
      .post('/api/v1/change-approval/check')
      .send({ token: firstToken })
      .expect(422);

    let detail = (await agent.get(`/api/v1/changes/${created.id}`).expect(200)).body;
    expect(detail.status).toBe('PLANNED');
    expect(detail.events.at(-1)).toMatchObject({
      action: 'rejected',
      body: 'Recusada por Felipe pelo portal: Janela coincide com o fechamento do mês',
    });
    // Continua exigindo aprovação: não executa.
    expect(detail.can).toMatchObject({
      execute: false,
      registerApproval: true,
      requestApproval: true,
    });
    await agent.post(`/api/v1/changes/${created.id}/execute`).send({}).expect(422);

    detail = (
      await agent
        .post(`/api/v1/changes/${created.id}/approve`)
        .send({ note: 'Aprovado por telefone' })
        .expect(200)
    ).body;
    expect(detail.status).toBe('APPROVED');
    expect(detail.events.at(-1).body).toBe(
      'Aprovação de Felipe registrada por Marina: Aprovado por telefone',
    );
    detail = (
      await agent
        .post(`/api/v1/changes/${created.id}/cancel`)
        .send({ note: 'Fornecedor adiou' })
        .expect(200)
    ).body;
    expect(detail.status).toBe('CANCELED');
  });

  it('isolamento entre clientes, requisitante de outro cliente, vínculo de chamados e exclusão', async () => {
    const { agent, base, other, myTicket, requester } = await setup();
    const otherRequester = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const wrong = await agent
      .post('/api/v1/changes')
      .send({ ...base, approverId: otherRequester.id })
      .expect(422);
    expect(wrong.body.fields[0].field).toBe('approverId');

    const { agent: manager, user: managerUser } = await loginAs(app, prisma, { role: 'MANAGER' });
    const foreign = (
      await manager
        .post('/api/v1/changes')
        .send({ ...base, clientId: other.id, ownerId: managerUser.id })
        .expect(201)
    ).body;
    await agent.get(`/api/v1/changes/${foreign.id}`).expect(404);
    await agent.post(`/api/v1/changes/${foreign.id}/execute`).send({}).expect(404);
    await agent.delete(`/api/v1/changes/${foreign.id}`).expect(404);
    expect((await agent.get('/api/v1/changes').expect(200)).body.total).toBe(0);
    // Outro requisitante não decide GMUD que não é dele.
    const portal = withCsrf(await login(app, requester.email!));
    await portal
      .post(`/api/v1/portal/changes/${foreign.id}/decision`)
      .send({ decision: 'approve' })
      .expect(404);
    await agent.get('/api/v1/portal/changes').expect(403);
    await portal.get('/api/v1/changes').expect(403);

    const mine = (await agent.post('/api/v1/changes').send(base).expect(201)).body;
    let detail = (
      await agent
        .post(`/api/v1/changes/${mine.id}/tickets`)
        .send({ ticketIds: [myTicket.id, myTicket.id] })
        .expect(200)
    ).body;
    expect(detail.ticketCount).toBe(1);
    detail = (
      await agent
        .post(`/api/v1/changes/${mine.id}/tickets`)
        .send({ ticketIds: [myTicket.id] })
        .expect(200)
    ).body;
    expect(
      detail.events.filter((e: { action: string }) => e.action === 'ticket_linked'),
    ).toHaveLength(1);
    detail = (await agent.delete(`/api/v1/changes/${mine.id}/tickets/${myTicket.id}`).expect(200))
      .body;
    expect(detail.ticketCount).toBe(0);

    await agent.delete(`/api/v1/changes/${mine.id}`).expect(204);
    expect(await prisma.change.count({ where: { id: mine.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'change.deleted' } })).toBe(1);
  });
});
