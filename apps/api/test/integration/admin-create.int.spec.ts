import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAdmin, parseArgs } from '../../src/cli/admin-create';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createUser } from '../helpers/factories';

describe('T055: run admin:create (primeiro administrador)', () => {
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
    mailer.clear();
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('valida os argumentos (nome com espaços sem aspas; nunca recebe senha)', () => {
    expect(parseArgs(['Maria', 'Silva', 'maria@empresa.test'])).toEqual({
      name: 'Maria Silva',
      email: 'maria@empresa.test',
    });
    expect(parseArgs(['maria@empresa.test'])).toContain('Uso: run admin:create');
    expect(parseArgs(['Maria', 'nao-e-email'])).toContain('E-mail inválido.');
  });

  it('cria admin Pendente, envia o convite, reenvia se rodar de novo e recusa e-mail de outro usuário', async () => {
    const first = await createAdmin(app, ['Maria Silva', 'Maria@Empresa.test']);
    expect(first).toEqual({
      ok: true,
      message:
        'Administrador Maria Silva criado. Convite enviado para maria@empresa.test (vale 72 horas).',
    });
    const admin = await prisma.user.findFirstOrThrow({ where: { email: 'maria@empresa.test' } });
    expect(admin).toMatchObject({
      role: 'ADMIN',
      status: 'PENDING',
      passwordHash: null,
      createdById: null,
    });
    expect(mailer.lastTo('maria@empresa.test')?.text).toContain('/activate?token=');
    expect(
      await prisma.auditLog.count({ where: { action: 'user.created', actorType: 'SYSTEM' } }),
    ).toBe(1);

    mailer.clear();
    const again = await createAdmin(app, ['Maria Silva', 'maria@empresa.test']);
    expect(again.message).toContain('convite reenviado');
    expect(mailer.sent).toHaveLength(1);
    expect(await prisma.userToken.count({ where: { userId: admin.id, type: 'INVITE' } })).toBe(1);

    await createUser(prisma, { role: 'ANALYST', email: 'ana@empresa.test' });
    expect(await createAdmin(app, ['Ana', 'ana@empresa.test'])).toEqual({
      ok: false,
      message: 'Já existe um usuário com o e-mail ana@empresa.test.',
    });
  });
});
