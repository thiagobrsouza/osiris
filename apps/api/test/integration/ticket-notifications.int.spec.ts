import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, loginAs } from '../helpers/factories';

describe('H13/H15: e-mails do chamado com [INC-n]', () => {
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

  it('abertura, resposta, atribuição, status, fechamento e reabertura avisam a pessoa certa', async () => {
    const client = await createClient(prisma);
    const requester = await loginAs(app, prisma, {
      role: 'REQUESTER',
      clientId: client.id,
      name: 'Beatriz',
    });
    const analyst = await loginAs(app, prisma, { role: 'ANALYST', name: 'Rafael' });
    const colleague = await loginAs(app, prisma, { role: 'ANALYST', name: 'Marina' });
    const to = (who: { user: { email: string | null } }) => who.user.email!;

    // H09: confirmação ao requisitante, com a descrição.
    const created = await requester.agent
      .post('/api/v1/portal/tickets')
      .send({ subject: 'Impressora <b>parada</b>', description: 'Não imprime.' })
      .expect(201);
    const { id, protocol } = created.body;
    const opened = mailer.lastTo(to(requester))!;
    expect(opened.subject).toBe(`[${protocol}] Chamado aberto: Impressora <b>parada</b>`);
    expect(opened.text).toContain('Não imprime.');
    expect(opened.text).toContain(`/portal/tickets/${id}`);
    expect(opened.html).toContain('Impressora &lt;b&gt;parada&lt;/b&gt;');

    // H15: atribuição avisa o novo responsável (não quem atribuiu).
    mailer.clear();
    await analyst.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: 1, assigneeId: colleague.user.id })
      .expect(200);
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      [to(colleague), `[${protocol}] Chamado atribuído a você: Impressora <b>parada</b>`],
    ]);
    mailer.clear();
    await colleague.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: 2, assigneeId: colleague.user.id })
      .expect(200);
    expect(mailer.sent).toHaveLength(0);

    // H15/H13: resposta pública vai ao requisitante; nota interna não manda nada.
    await colleague.agent
      .post(`/api/v1/tickets/${id}/events`)
      .send({ type: 'NOTE', body: 'interno' })
      .expect(201);
    expect(mailer.sent).toHaveLength(0);
    await colleague.agent
      .post(`/api/v1/tickets/${id}/events`)
      .send({ type: 'REPLY', body: 'Troque o toner.' })
      .expect(201);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.lastTo(to(requester))!.subject).toBe(
      `[${protocol}] Nova resposta: Impressora <b>parada</b>`,
    );
    expect(mailer.lastTo(to(requester))!.text).toContain('> Troque o toner.');

    // H13: mudança de status avisa o requisitante.
    mailer.clear();
    const waiting = await prisma.ticketStatus.findFirstOrThrow({
      where: { name: 'Aguardando retorno' },
    });
    const current = await prisma.ticket.findUniqueOrThrow({ where: { id } });
    await colleague.agent
      .patch(`/api/v1/tickets/${id}`)
      .send({ version: current.version, statusId: waiting.id })
      .expect(200);
    expect(mailer.lastTo(to(requester))!.subject).toBe(
      `[${protocol}] Status: Aguardando retorno: Impressora <b>parada</b>`,
    );

    // H11: resposta do requisitante avisa o responsável.
    mailer.clear();
    await requester.agent
      .post(`/api/v1/portal/tickets/${id}/replies`)
      .send({ body: 'Troquei, funcionou.' })
      .expect(201);
    expect(mailer.sent.map((m) => m.to)).toEqual([to(colleague)]);
    expect(mailer.sent[0]!.subject).toContain(`[${protocol}] Nova resposta do requisitante`);
    expect(mailer.sent[0]!.text).toContain(`/tickets/${id}`);

    // H12: fechar e reabrir avisam o responsável, nunca o próprio requisitante.
    mailer.clear();
    await requester.agent.post(`/api/v1/portal/tickets/${id}/close`).expect(200);
    await requester.agent
      .post(`/api/v1/portal/tickets/${id}/reopen`)
      .send({ reason: 'Parou de novo' })
      .expect(200);
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      [to(colleague), `[${protocol}] Fechado pelo requisitante: Impressora <b>parada</b>`],
      [to(colleague), `[${protocol}] Chamado reaberto: Impressora <b>parada</b>`],
    ]);
    expect(mailer.sent[1]!.text).toContain('> Parou de novo');
  });

  it('H14: aberto pelo analista, o requisitante recebe a confirmação', async () => {
    const client = await createClient(prisma);
    const requester = await loginAs(app, prisma, { role: 'REQUESTER', clientId: client.id });
    const analyst = await loginAs(app, prisma, { role: 'ANALYST' });
    const res = await analyst.agent
      .post('/api/v1/tickets')
      .send({
        clientId: client.id,
        requesterId: requester.user.id,
        subject: 'VPN',
        description: 'Sem acesso',
      })
      .expect(201);
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      [requester.user.email, `[${res.body.protocol}] Chamado aberto: VPN`],
    ]);
  });
});
