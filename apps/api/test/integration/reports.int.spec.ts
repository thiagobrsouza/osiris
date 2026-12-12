import type { INestApplication } from '@nestjs/common';
import readXlsxFile from 'read-excel-file/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';

const at = (iso: string) => new Date(`${iso}-03:00`);

describe('H30: relatórios de chamados', () => {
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
    const status = (c: string) => statuses.find((s) => s.category === c)!.id;
    const vida = await createClient(prisma, 'Vida');
    const horizonte = await createClient(prisma, 'Horizonte');
    const beatriz = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: vida.id,
      name: 'Beatriz',
    });
    const carlos = await createUser(prisma, {
      role: 'REQUESTER',
      clientId: horizonte.id,
      name: 'Carlos',
    });
    const mariana = await createUser(prisma, { role: 'ANALYST', name: 'Mariana' });
    const ticket = (
      requester: { id: string; clientId: string | null },
      subject: string,
      createdAt: string,
      category = 'OPEN',
      resolutionSeconds = 0,
      assigneeId: string | null = null,
    ) =>
      prisma.ticket.create({
        data: {
          clientId: requester.clientId!,
          requesterId: requester.id,
          assigneeId,
          statusId: status(category),
          subject,
          description: 'x',
          createdAt: at(createdAt),
          resolutionSeconds,
          resolvedAt: category === 'OPEN' ? null : at(createdAt),
        },
      });
    await ticket(beatriz, 'Senha do e-mail', '2026-11-01T00:30:00', 'RESOLVED', 3600, mariana.id);
    await ticket(beatriz, 'senha do  E-MAIL', '2026-11-01T23:59:00', 'CLOSED', 7200, mariana.id);
    await ticket(beatriz, 'Impressora', '2026-11-02T10:00:00');
    await ticket(carlos, 'Senha do e-mail', '2026-11-03T10:00:00', 'RESOLVED', 1800);
    await ticket(carlos, 'VPN', '2026-11-03T11:00:00', 'OPEN', 0, mariana.id);
    // Fora do período (antes e depois, no limite do fuso).
    await ticket(beatriz, 'Antes', '2026-10-31T23:59:00');
    await ticket(beatriz, 'Depois', '2026-11-04T00:00:00');
    return { vida, horizonte, mariana };
  }

  it('consolida por cliente, período e analista, com totais, tempo médio e top 10', async () => {
    const { vida, mariana } = await setup();
    const { agent } = await loginAs(app, prisma, { role: 'MANAGER' });
    const base = '/api/v1/reports/tickets?from=2026-11-01&to=2026-11-03';

    const byClient = (await agent.get(`${base}&view=client`).expect(200)).body;
    expect(byClient.totals).toEqual({ total: 5, concluded: 3, avgResolutionSeconds: 4200 });
    expect(byClient.groups).toEqual([
      { key: vida.id, label: 'Vida', total: 3, concluded: 2, avgResolutionSeconds: 5400 },
      expect.objectContaining({
        label: 'Horizonte',
        total: 2,
        concluded: 1,
        avgResolutionSeconds: 1800,
      }),
    ]);
    expect(byClient.topRequests).toEqual([
      { subject: 'Senha do e-mail', count: 3 },
      { subject: 'Impressora', count: 1 },
      { subject: 'VPN', count: 1 },
    ]);

    const byPeriod = (await agent.get(`${base}&view=period`).expect(200)).body;
    expect(byPeriod.filters.granularity).toBe('day');
    expect(
      byPeriod.groups.map((g: { label: string; total: number }) => [g.label, g.total]),
    ).toEqual([
      ['01/11/2026', 2],
      ['02/11/2026', 1],
      ['03/11/2026', 2],
    ]);
    const months = (
      await agent
        .get('/api/v1/reports/tickets?view=period&from=2026-01-01&to=2026-12-31')
        .expect(200)
    ).body;
    expect(months.filters.granularity).toBe('month');
    expect(months.groups.map((g: { label: string }) => g.label)).toEqual(['out/2026', 'nov/2026']);

    const byAnalyst = (await agent.get(`${base}&view=analyst`).expect(200)).body;
    expect(byAnalyst.groups).toEqual([
      { key: mariana.id, label: 'Mariana', total: 3, concluded: 2, avgResolutionSeconds: 5400 },
      { key: '', label: 'Sem responsável', total: 2, concluded: 1, avgResolutionSeconds: 1800 },
    ]);

    const filtered = (
      await agent.get(`${base}&clientId=${vida.id}&assigneeId=${mariana.id}`).expect(200)
    ).body;
    expect(filtered.totals.total).toBe(2);

    // Validação: período invertido ou longo demais.
    const bad = await agent
      .get('/api/v1/reports/tickets?from=2026-11-03&to=2026-11-01')
      .expect(400);
    expect(bad.body.fields).toEqual([
      { field: 'to', message: 'A data final deve ser igual ou posterior à inicial.' },
    ]);
    await agent.get('/api/v1/reports/tickets?from=2025-01-01&to=2026-11-01').expect(400);
  });

  it('respeita o escopo do analista, nega o requisitante e gera a planilha', async () => {
    const { vida } = await setup();
    const { user, agent } = await loginAs(app, prisma, { role: 'ANALYST', allClients: false });
    await prisma.userClient.create({ data: { userId: user.id, clientId: vida.id } });
    const options = (await agent.get('/api/v1/reports/options').expect(200)).body;
    expect(options).toEqual({
      clients: [{ id: vida.id, name: 'Vida' }],
      analysts: [expect.objectContaining({ name: 'Mariana' })],
    });
    const query = 'from=2026-11-01&to=2026-11-03&view=client';
    const report = (await agent.get(`/api/v1/reports/tickets?${query}`).expect(200)).body;
    expect(report.groups.map((g: { label: string }) => g.label)).toEqual(['Vida']);
    expect(report.totals.total).toBe(3);

    const res = await agent
      .get(`/api/v1/reports/tickets.xlsx?${query}`)
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="relatorio-chamados-2026-11-01-a-2026-11-03.xlsx"',
    );
    const sheets = await readXlsxFile(res.body as Buffer);
    expect(sheets.map((s) => s.sheet)).toEqual([
      'Resumo',
      'Por cliente',
      'Top 10 solicitações',
      'Chamados',
    ]);
    expect(sheets[0]!.data).toContainEqual(['Chamados no período', 3]);
    expect(sheets[0]!.data).toContainEqual(['Tempo médio de resolução', '1 h 30 min']);
    expect(sheets[1]!.data[1]).toEqual(['Vida', 3, 2, '1 h 30 min', 1.5]);
    expect(sheets[3]!.data).toHaveLength(4);
    expect(sheets[3]!.data[0]![0]).toBe('Protocolo');
    expect(sheets[3]!.data[1]).toEqual(
      expect.arrayContaining([
        'Senha do e-mail',
        'Vida',
        'Beatriz',
        'Mariana',
        'Resolvido',
        'Média',
      ]),
    );

    const requester = await loginAs(app, prisma, { role: 'REQUESTER', clientId: vida.id });
    await requester.agent.get(`/api/v1/reports/tickets?${query}`).expect(403);
  });
});
