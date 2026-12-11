import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import { addDays, fromIsoDate, todayIso } from '../../src/common/validation/dates';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

describe('H14/H25: dashboard inicial', () => {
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

  async function setup() {
    const statuses = await prisma.ticketStatus.findMany();
    const byCategory = (c: string) => statuses.find((s) => s.category === c)!;
    const mine = await createClient(prisma, 'Vida Plena');
    const other = await createClient(prisma, 'Horizonte');
    const requester = await createUser(prisma, { role: 'REQUESTER', clientId: mine.id });
    const otherRequester = await createUser(prisma, { role: 'REQUESTER', clientId: other.id });
    const ticket = (
      clientId: string,
      requesterId: string,
      category: string,
      subject: string,
      createdAt = new Date(),
    ) =>
      prisma.ticket.create({
        data: {
          clientId,
          requesterId,
          statusId: byCategory(category).id,
          subject,
          description: 'x',
          createdAt,
        },
      });
    await ticket(mine.id, requester.id, 'OPEN', 'VPN caiu');
    await ticket(mine.id, requester.id, 'OPEN', 'Impressora');
    await ticket(mine.id, requester.id, 'IN_PROGRESS', 'Notebook lento');
    await ticket(mine.id, requester.id, 'RESOLVED', 'Senha');
    await ticket(
      mine.id,
      requester.id,
      'IN_PROGRESS',
      'Antigo',
      new Date(Date.now() - 60 * 86_400_000),
    );
    await ticket(other.id, otherRequester.id, 'OPEN', 'De outro cliente');

    const type = await prisma.assetType.create({ data: { name: 'Software' } });
    const maker = await prisma.manufacturer.create({ data: { name: 'Microsoft' } });
    const model = await prisma.assetModel.create({
      data: { name: 'M365', manufacturerId: maker.id, typeId: type.id },
    });
    const today = todayIso();
    const license = (clientId: string, name: string, days: number, archived = false) =>
      prisma.license.create({
        data: {
          clientId,
          modelId: model.id,
          name,
          quantity: 10,
          entryDate: fromIsoDate('2026-01-01'),
          expiryDate: fromIsoDate(addDays(today, days)),
          archivedAt: archived ? new Date() : null,
        },
      });
    const m365 = await license(mine.id, 'Microsoft 365', 18);
    await license(mine.id, 'Adobe', 5);
    await license(mine.id, 'AutoCAD', 45);
    await license(mine.id, 'Arquivada', 3, true);
    await license(mine.id, 'Vencida', -2);
    await license(other.id, 'Licença de outro', 4);
    const asset = await prisma.asset.create({
      data: {
        clientId: mine.id,
        modelId: model.id,
        name: 'NB-01',
        entryDate: fromIsoDate('2026-01-01'),
      },
    });
    await prisma.assetLicense.create({ data: { assetId: asset.id, licenseId: m365.id } });
    await prisma.asset.create({
      data: {
        clientId: other.id,
        modelId: model.id,
        name: 'NB-OUT',
        entryDate: fromIsoDate('2026-01-01'),
      },
    });
    return { mine };
  }

  it('números, gráfico do período, licenças a vencer e recentes só dos clientes do usuário', async () => {
    const { mine } = await setup();
    const { agent, user } = await loginAs(app, prisma, { role: 'ANALYST', allClients: false });
    await prisma.userClient.create({ data: { userId: user.id, clientId: mine.id } });

    const body = (await agent.get('/api/v1/dashboard').expect(200)).body;
    expect(body.tickets.active).toBe(4);
    expect(body.tickets.open).toBe(2);
    expect(body.tickets.periodTotal).toBe(4);
    expect(
      body.tickets.byStatus.map((s: { category: string; count: number }) => [s.category, s.count]),
    ).toEqual([
      ['OPEN', 2],
      ['IN_PROGRESS', 1],
      ['RESOLVED', 1],
    ]);
    expect(body.inventory).toEqual({ assets: 1, licensesExpiring: 2 });
    expect(
      body.expiringLicenses.map((l: { name: string; daysLeft: number; used: number }) => [
        l.name,
        l.daysLeft,
        l.used,
      ]),
    ).toEqual([
      ['Adobe', 5, 0],
      ['Microsoft 365', 18, 1],
    ]);
    expect(body.recentTickets).toHaveLength(5);
    expect(body.recentTickets.every((t: { client: string }) => t.client === 'Vida Plena')).toBe(
      true,
    );
    expect(body.recentTickets[0].protocol).toMatch(/^INC-\d+$/);
  });

  it('com todos os clientes vê tudo; requisitante não acessa', async () => {
    await setup();
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const body = (await agent.get('/api/v1/dashboard').expect(200)).body;
    expect(body.tickets.active).toBe(5);
    expect(body.inventory).toEqual({ assets: 2, licensesExpiring: 3 });

    const { agent: requester } = await loginAs(app, prisma, { role: 'REQUESTER' });
    await requester.get('/api/v1/dashboard').expect(403);
  });
});
