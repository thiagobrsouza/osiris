import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SAMPLE_USERS, seed } from '../../prisma/seed';
import { verifyPassword } from '../../src/common/security/password';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { SECURITY_SETTING_KEY } from '../../src/modules/settings/security-settings';
import { createTestPrisma, resetDatabase } from '../helpers/database';

const PASSWORD = 'senha-de-exemplo-para-testes';

describe('seed', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  beforeEach(async () => resetDatabase(prisma));
  afterAll(async () => prisma.$disconnect());

  it('cria configurações, clientes e usuários de exemplo, e é idempotente', async () => {
    await seed(prisma, { sampleData: true, samplePassword: PASSWORD });
    await seed(prisma, { sampleData: true, samplePassword: PASSWORD });

    expect(await prisma.setting.findUnique({ where: { key: SECURITY_SETTING_KEY } })).toMatchObject(
      {
        value: { passwordMinLength: 12, maxLoginAttempts: 5 },
      },
    );
    expect(await prisma.client.count()).toBe(3);
    expect(await prisma.user.count()).toBe(SAMPLE_USERS.length);

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@osiris.test' } });
    expect(admin).toMatchObject({ role: 'ADMIN', status: 'ACTIVE', allClients: true });
    expect(await verifyPassword(admin.passwordHash!, PASSWORD)).toBe(true);

    const rafael = await prisma.user.findUniqueOrThrow({
      where: { email: 'rafael@osiris.test' },
      include: { clients: { include: { client: true } } },
    });
    expect(rafael.allClients).toBe(false);
    expect(rafael.clients.map((c) => c.client.name)).toEqual(['Clínica Vida Plena Ltda.']);

    const pending = await prisma.user.findUniqueOrThrow({
      where: { email: 'daniela@aurora.test' },
    });
    expect(pending).toMatchObject({ status: 'PENDING', passwordHash: null, role: 'REQUESTER' });
    expect(pending.clientId).not.toBeNull();

    const statuses = await prisma.ticketStatus.findMany({ orderBy: { position: 'asc' } });
    expect(statuses.map((s) => [s.name, s.category, s.system])).toEqual([
      ['Aberto', 'OPEN', true],
      ['Em atendimento', 'IN_PROGRESS', false],
      ['Aguardando retorno', 'WAITING_REQUESTER', false],
      ['Resolvido', 'RESOLVED', false],
      ['Fechado', 'CLOSED', false],
      ['Encerrado sem resposta', 'CLOSED', false],
    ]);
    expect(await prisma.setting.findUnique({ where: { key: 'ticketFlow' } })).toMatchObject({
      value: { reopenDays: 7 },
    });
    const tickets = await prisma.ticket.findMany({ orderBy: { number: 'asc' } });
    expect(tickets.map((t) => t.number)).toEqual([1, 2]);
  });

  it('sem dados de exemplo (produção) cria só as configurações', async () => {
    await seed(prisma, { sampleData: false });
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.setting.count()).toBe(3);
    expect(await prisma.ticketStatus.count()).toBe(6);
    expect(await prisma.ticket.count()).toBe(0);
  });

  it('recusa dados de exemplo sem senha definida', async () => {
    await expect(seed(prisma, { sampleData: true })).rejects.toThrow('SEED_USER_PASSWORD');
  });
});
