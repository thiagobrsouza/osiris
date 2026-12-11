import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import {
  AUTO_CLOSE_NOTE,
  TicketAutomationService,
} from '../../src/modules/tickets/ticket-automation.service';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, loginAs, withCsrf } from '../helpers/factories';

const DAY = 86_400_000;

describe('H17: automação por inatividade (relógio falso)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mailer: MemoryMailer;
  let automation: TicketAutomationService;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    mailer = app.get(Mailer) as MemoryMailer;
    automation = app.get(TicketAutomationService);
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

  async function openTicket() {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const portal = withCsrf(await login(app, requester.email!));
    const created = await portal
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Wi-Fi', description: 'Sem sinal' })
      .expect(201);
    mailer.clear();
    return {
      id: created.body.id as string,
      requester,
      portal,
      t0: new Date(created.body.createdAt as string),
    };
  }
  const state = (id: string) =>
    prisma.ticket.findUniqueOrThrow({
      where: { id },
      include: { status: true, events: { orderBy: { createdAt: 'asc' } } },
    });
  const at = (t0: Date, days: number) => new Date(t0.getTime() + days * DAY + 60_000);

  it('Aberto → Em atendimento (1 d) → Aguardando retorno com cobrança (2 d) → Encerrado sem resposta (7 d)', async () => {
    const { id, requester, t0 } = await openTicket();

    expect(await automation.runAt(at(t0, 0.5))).toEqual({
      firstTransition: 0,
      noResponse: 0,
      autoClose: 0,
    });
    expect(await automation.runAt(at(t0, 1))).toMatchObject({ firstTransition: 1 });
    expect((await state(id)).status.name).toBe('Em atendimento');
    expect(mailer.sent).toHaveLength(0);

    expect(await automation.runAt(at(t0, 2))).toMatchObject({ noResponse: 1 });
    let ticket = await state(id);
    expect(ticket.status.name).toBe('Aguardando retorno');
    expect(ticket.events.find((e) => e.type === 'REMINDER')?.body).toContain(
      'sem retorno há 2 dias',
    );
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      [requester.email, `[INC-${ticket.number}] Aguardando seu retorno: Wi-Fi`],
    ]);

    // Idempotente: rodar de novo não duplica cobrança nem mudança.
    expect(await automation.runAt(at(t0, 2))).toEqual({
      firstTransition: 0,
      noResponse: 0,
      autoClose: 0,
    });
    expect(await automation.runAt(at(t0, 6))).toEqual({
      firstTransition: 0,
      noResponse: 0,
      autoClose: 0,
    });
    expect(mailer.sent).toHaveLength(1);

    expect(await automation.runAt(at(t0, 7))).toMatchObject({ autoClose: 1 });
    ticket = await state(id);
    expect(ticket.status.name).toBe('Encerrado sem resposta');
    expect(ticket.closedAt).not.toBeNull();
    expect(ticket.openPeriodStartedAt).toBeNull();
    expect(ticket.events.some((e) => e.type === 'SYSTEM' && e.body === AUTO_CLOSE_NOTE)).toBe(true);
    expect(ticket.events.filter((e) => e.type === 'CHANGE').map((e) => e.channel)).toEqual([
      'SYSTEM',
      'SYSTEM',
      'SYSTEM',
    ]);
    expect(mailer.sent.at(-1)!.subject).toContain('Chamado encerrado sem resposta');
    expect(await automation.runAt(at(t0, 30))).toEqual({
      firstTransition: 0,
      noResponse: 0,
      autoClose: 0,
    });
    expect(mailer.sent).toHaveLength(2);
  });

  it('qualquer interação reinicia a contagem; o requisitante vê cobrança e aviso no portal', async () => {
    const { id, portal, t0 } = await openTicket();
    await automation.runAt(at(t0, 1));
    // Resposta do requisitante no dia 1,5: a cobrança só vem 2 dias depois dela.
    await prisma.ticket.update({
      where: { id },
      data: { lastActivityAt: at(t0, 1.5), lastRequesterActivityAt: at(t0, 1.5) },
    });
    expect((await automation.runAt(at(t0, 2))).noResponse).toBe(0);
    expect((await automation.runAt(at(t0, 3.5))).noResponse).toBe(1);

    // O requisitante responde: volta para Em atendimento, zera a etapa e reinicia a contagem.
    await portal
      .post(`/api/v1/portal/tickets/${id}/replies`)
      .send({ body: 'Ainda sem sinal' })
      .expect(201);
    const ticket = await state(id);
    expect(ticket.status.name).toBe('Em atendimento');
    expect(ticket.automationStage).toBe(0);

    const detail = await portal.get(`/api/v1/portal/tickets/${id}`).expect(200);
    expect(detail.body.events.map((e: { type: string }) => e.type)).toContain('REMINDER');
  });

  it('sem aviso ligado não envia e-mail ao encerrar; prazos configurados valem nos próximos cálculos', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const flow = (await agent.get('/api/v1/settings/ticket-flow').expect(200)).body;
    await agent
      .put('/api/v1/settings/ticket-flow')
      .send({
        ...flow,
        firstTransition: { ...flow.firstTransition, days: 3 },
        autoClose: { ...flow.autoClose, days: 10, notifyRequester: false },
      })
      .expect(200);
    const { id, t0 } = await openTicket();
    expect((await automation.runAt(at(t0, 2))).firstTransition).toBe(0);
    expect((await automation.runAt(at(t0, 3))).firstTransition).toBe(1);

    const waiting = await prisma.ticketStatus.findFirstOrThrow({
      where: { name: 'Aguardando retorno' },
    });
    await prisma.ticket.update({
      where: { id },
      data: { statusId: waiting.id, automationStage: 2 },
    });
    expect((await automation.runAt(at(t0, 9))).autoClose).toBe(0);
    expect((await automation.runAt(at(t0, 10))).autoClose).toBe(1);
    expect(mailer.sent).toHaveLength(0);
  });
});
