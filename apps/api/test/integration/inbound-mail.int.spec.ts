import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { InboundMailService } from '../../src/modules/inbound-mail/inbound-mail.service';
import { Mailbox, MemoryMailbox } from '../../src/modules/inbound-mail/mailbox';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login, withCsrf } from '../helpers/factories';

describe('H13: respostas por e-mail', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mailer: MemoryMailer;
  let mailbox: MemoryMailbox;
  let inbound: InboundMailService;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    mailer = app.get(Mailer) as MemoryMailer;
    mailbox = app.get(Mailbox) as MemoryMailbox;
    inbound = app.get(InboundMailService);
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await seed(prisma, { sampleData: false });
    mailer.clear();
    mailbox.inbox.length = 0;
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function setup() {
    const client = await createClient(prisma);
    const analyst = await createUser(prisma, { role: 'ANALYST' });
    const requester = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      email: 'Beatriz@Vida.test',
    });
    const portal = withCsrf(await login(app, requester.email!));
    const created = await portal
      .post('/api/v1/portal/tickets')
      .send({ subject: 'VPN', description: 'Sem acesso' })
      .expect(201);
    const waiting = await prisma.ticketStatus.findFirstOrThrow({
      where: { name: 'Aguardando retorno' },
    });
    await prisma.ticket.update({
      where: { id: created.body.id },
      data: { assigneeId: analyst.id, statusId: waiting.id },
    });
    mailer.clear();
    return {
      id: created.body.id as string,
      protocol: created.body.protocol as string,
      requester,
      analyst,
      portal,
    };
  }

  it('resposta do requisitante entra no histórico sem o texto citado, como pela web', async () => {
    const { id, protocol, requester, analyst } = await setup();
    const messageId = mailbox.deliver({
      from: 'BEATRIZ@vida.test',
      subject: `RE: [${protocol}] Nova resposta: VPN`,
      text: 'Reiniciei e voltou.\n\nEm qua., 10 de dez. de 2026 às 11:10, Osiris escreveu:\n> Pode reiniciar?',
    });
    expect(await inbound.poll()).toEqual(['replied']);
    expect(mailbox.inbox).toHaveLength(0);

    const ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id },
      include: { status: true, events: true },
    });
    const reply = ticket.events.find((e) => e.type === 'REPLY')!;
    expect(reply).toMatchObject({
      body: 'Reiniciei e voltou.',
      channel: 'EMAIL',
      authorId: requester.id,
      emailMessageId: messageId,
    });
    expect(ticket.status.name).toBe('Em atendimento');
    expect(mailer.sent.map((m) => m.to)).toEqual([analyst.email]);

    // Mesma mensagem de novo (ex.: não marcada como lida): nada é duplicado.
    mailbox.deliver({
      from: 'beatriz@vida.test',
      subject: `RE: [${protocol}] VPN`,
      text: 'Reiniciei e voltou.',
      messageId,
    });
    expect(await inbound.poll()).toEqual(['duplicate']);
    expect(await prisma.ticketEvent.count({ where: { ticketId: id, type: 'REPLY' } })).toBe(1);
  });

  it('remetente diferente, sem protocolo, protocolo inexistente ou só citação: ignorado, nada criado', async () => {
    const { id, protocol } = await setup();
    mailbox.deliver({ from: 'intruso@fora.test', subject: `RE: [${protocol}] VPN`, text: 'Oi' });
    mailbox.deliver({ from: 'beatriz@vida.test', subject: 'Dúvida sem protocolo', text: 'Oi' });
    mailbox.deliver({ from: 'beatriz@vida.test', subject: 'RE: [INC-99999] VPN', text: 'Oi' });
    mailbox.deliver({
      from: 'beatriz@vida.test',
      subject: `RE: [${protocol}] VPN`,
      text: '> só citação',
    });
    expect(await inbound.poll()).toEqual([
      'wrong-sender',
      'no-protocol',
      'unknown-ticket',
      'empty',
    ]);
    expect(mailbox.inbox).toHaveLength(0);
    expect(await prisma.ticketEvent.count({ where: { ticketId: id } })).toBe(0);
    expect(mailer.sent).toHaveLength(0);
  });

  it('chamado fechado: reabre dentro do prazo; fora do prazo orienta abrir novo chamado', async () => {
    const { id, protocol, portal, requester } = await setup();
    await portal.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    mailer.clear();
    mailbox.deliver({
      from: 'beatriz@vida.test',
      subject: `RE: [${protocol}] VPN`,
      text: 'Parou de novo.',
    });
    expect(await inbound.poll()).toEqual(['reopened']);
    let ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id },
      include: { status: true },
    });
    expect(ticket.status.name).toBe('Aberto');
    expect(
      await prisma.ticketEvent.findFirst({ where: { ticketId: id, channel: 'EMAIL' } }),
    ).toMatchObject({ body: 'Parou de novo.' });

    await portal.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    await prisma.ticket.update({
      where: { id },
      data: { closedAt: new Date(Date.now() - 8 * 86_400_000) },
    });
    mailer.clear();
    mailbox.deliver({
      from: 'beatriz@vida.test',
      subject: `RE: [${protocol}] VPN`,
      text: 'Ainda com problema.',
    });
    expect(await inbound.poll()).toEqual(['reopen-expired']);
    ticket = await prisma.ticket.findUniqueOrThrow({ where: { id }, include: { status: true } });
    expect(ticket.status.category).toBe('CLOSED');
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      [requester.email, `[${protocol}] Chamado encerrado: VPN`],
    ]);
    expect(mailer.sent[0]!.text).toContain('abra um novo chamado');
  });
});
