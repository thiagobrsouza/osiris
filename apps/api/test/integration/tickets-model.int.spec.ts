import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

describe('T026: modelo de chamados', () => {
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

  async function newTicket(clientId: string, requesterId: string) {
    const open = await prisma.ticketStatus.findFirstOrThrow({ where: { category: 'OPEN' } });
    return prisma.ticket.create({
      data: {
        clientId,
        requesterId,
        statusId: open.id,
        subject: 'Teste',
        description: 'Descrição',
      },
    });
  }

  it('protocolo INC-n sequencial; histórico removido junto com o chamado', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    const first = await newTicket(client.id, requester.id);
    const second = await newTicket(client.id, requester.id);
    expect(second.number).toBe(first.number + 1);
    expect(first).toMatchObject({ priority: 'MEDIUM', version: 1, resolutionSeconds: 0 });
    expect(first.openPeriodStartedAt).not.toBeNull();

    await prisma.ticketEvent.create({ data: { ticketId: first.id, type: 'REPLY', body: 'Oi' } });
    await prisma.ticket.delete({ where: { id: first.id } });
    expect(await prisma.ticketEvent.count()).toBe(0);
  });

  it('cliente ou requisitante com chamados não pode ser excluído (orienta arquivar/inativar)', async () => {
    const client = await createClient(prisma);
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
    await newTicket(client.id, requester.id);
    const { agent } = await loginAs(app, prisma, { role: 'ADMIN' });

    expect((await agent.delete(`/api/v1/requesters/${requester.id}`).expect(422)).body.code).toBe(
      'REQUESTER_IN_USE',
    );
    expect((await agent.delete(`/api/v1/clients/${client.id}`).expect(422)).body.code).toBe(
      'CLIENT_IN_USE',
    );
  });
});
