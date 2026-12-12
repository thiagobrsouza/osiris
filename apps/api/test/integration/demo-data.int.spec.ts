import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { TEST_PASSWORD, login } from '../helpers/factories';

const options = { sampleData: true, samplePassword: TEST_PASSWORD, demoData: true };

describe('T049: dados de demonstração', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });
  beforeEach(async () => resetDatabase(prisma));
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('popula todas as áreas, sem duplicar ao rodar de novo e sem misturar clientes', async () => {
    await seed(prisma, options);
    const counts = async () => ({
      users: await prisma.user.count(),
      assets: await prisma.asset.count(),
      licenses: await prisma.license.count(),
      tickets: await prisma.ticket.count(),
      changes: await prisma.change.count(),
      articles: await prisma.kbArticle.count(),
      shifts: await prisma.onCallShift.count(),
    });
    const first = await counts();
    expect(first).toEqual({
      users: 10,
      assets: 13,
      licenses: 5,
      tickets: 12,
      changes: 4,
      articles: 5,
      shifts: 2,
    });
    await seed(prisma, options);
    expect(await counts()).toEqual(first);

    // Coerência entre clientes: responsável, vínculos, ativos dos chamados e aprovadores.
    const assets = await prisma.asset.findMany({
      include: { owner: true, licenses: { include: { license: true } } },
    });
    for (const asset of assets) {
      if (asset.owner) expect(asset.owner.clientId).toBe(asset.clientId);
      for (const link of asset.licenses) expect(link.license.clientId).toBe(asset.clientId);
    }
    const licenses = await prisma.license.findMany({
      include: { _count: { select: { assets: true } } },
    });
    for (const license of licenses)
      expect(license._count.assets).toBeLessThanOrEqual(license.quantity);
    const tickets = await prisma.ticket.findMany({ include: { asset: true, requester: true } });
    for (const ticket of tickets) {
      expect(ticket.requester.clientId).toBe(ticket.clientId);
      if (ticket.asset) expect(ticket.asset.clientId).toBe(ticket.clientId);
      if (ticket.resolvedAt) expect(ticket.resolutionSeconds).toBeGreaterThan(0);
    }
    const changes = await prisma.change.findMany({
      include: { approver: true, tickets: { include: { ticket: true } } },
    });
    for (const change of changes) {
      if (change.approver) expect(change.approver.clientId).toBe(change.clientId);
      for (const link of change.tickets) expect(link.ticket.clientId).toBe(change.clientId);
    }
  });

  it('as telas mostram o sistema populado, respeitando o escopo do analista', async () => {
    await seed(prisma, options);
    const admin = (await login(app, 'admin@osiris.test')).agent;
    const dashboard = (await admin.get('/api/v1/dashboard').expect(200)).body;
    expect(dashboard.tickets.periodTotal).toBeGreaterThanOrEqual(10);
    expect(dashboard.expiringLicenses.length).toBeGreaterThan(0);
    expect((await admin.get('/api/v1/changes').expect(200)).body.total).toBe(4);
    const kb = (await admin.get('/api/v1/kb?search=senha').expect(200)).body;
    expect(kb.items.map((a: { title: string }) => a.title)).toEqual([
      'Como redefinir a senha do Microsoft 365',
    ]);

    // Rafael só atende a Clínica Vida Plena.
    const rafael = (await login(app, 'rafael@osiris.test')).agent;
    const vida = await prisma.client.findFirstOrThrow({
      where: { name: { startsWith: 'Clínica' } },
    });
    const assets = (await rafael.get('/api/v1/assets').expect(200)).body.items as {
      client: { id: string };
    }[];
    expect(assets.length).toBeGreaterThan(0);
    expect(assets.every((a) => a.client.id === vida.id)).toBe(true);
  });
});
