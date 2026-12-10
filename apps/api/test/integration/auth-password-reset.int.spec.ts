import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { TEST_PASSWORD, createUser, login } from '../helpers/factories';

const FORGOT = '/api/v1/auth/password/forgot';
const RESET = '/api/v1/auth/password/reset';
const NEW_PASSWORD = 'outra-senha-bem-forte';

describe('H02: recuperar senha', () => {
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

  const http = () => request(app.getHttpServer());

  async function requestCode(email: string): Promise<string> {
    await http().post(FORGOT).send({ email }).expect(202);
    return /\b(\d{6})\b/.exec(mailer.lastTo(email.toLowerCase())!.text)![1]!;
  }

  it('H02: e-mail ativo recebe código de 6 dígitos válido por 15 min', async () => {
    const user = await createUser(prisma);
    const code = await requestCode(user.email!);
    expect(code).toMatch(/^\d{6}$/);
    const token = await prisma.userToken.findFirstOrThrow({
      where: { userId: user.id, type: 'PASSWORD_RESET' },
    });
    expect(token.tokenHash).not.toContain(code);
    const minutes = (token.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14.9);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it('H02: e-mail não cadastrado (ou não ativo) vê a mesma resposta e nada é enviado', async () => {
    await createUser(prisma, { email: 'pendente@teste.test', status: 'PENDING' });
    const unknown = await http().post(FORGOT).send({ email: 'ninguem@teste.test' }).expect(202);
    const pending = await http().post(FORGOT).send({ email: 'pendente@teste.test' }).expect(202);
    expect(unknown.body).toEqual(pending.body);
    expect(mailer.sent).toHaveLength(0);
  });

  it('H02: código certo troca a senha e revoga todas as sessões', async () => {
    const user = await createUser(prisma);
    const session = await login(app, user.email!);
    const code = await requestCode(user.email!);

    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(204);
    await session.agent.get('/api/v1/auth/me').expect(401);
    await http()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(401);
    await login(app, user.email!, NEW_PASSWORD);
    expect(
      await prisma.auditLog.count({ where: { action: 'auth.password_reset', actorId: user.id } }),
    ).toBe(1);
  });

  it('H02: código usado não vale de novo', async () => {
    const user = await createUser(prisma);
    const code = await requestCode(user.email!);
    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(204);
    const again = await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: 'mais-uma-senha-forte' })
      .expect(422);
    expect(again.body).toMatchObject({
      code: 'RESET_CODE_INVALID',
      message: 'Código inválido ou expirado. Peça um novo código.',
    });
  });

  it('H02: código expirado é recusado', async () => {
    const user = await createUser(prisma);
    const code = await requestCode(user.email!);
    await prisma.userToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(422);
  });

  it('H02: após 5 erros o código é invalidado', async () => {
    const user = await createUser(prisma);
    const code = await requestCode(user.email!);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      await http()
        .post(RESET)
        .send({ email: user.email, code: wrong, newPassword: NEW_PASSWORD })
        .expect(422);
    }
    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(422);
    expect(
      await prisma.auditLog.count({
        where: { action: 'auth.password_reset_failed', actorId: user.id },
      }),
    ).toBe(5);
  });

  it('H02: pedir outro código invalida o anterior', async () => {
    const user = await createUser(prisma);
    const first = await requestCode(user.email!);
    let second = await requestCode(user.email!);
    while (second === first) second = await requestCode(user.email!);
    await http()
      .post(RESET)
      .send({ email: user.email, code: first, newPassword: NEW_PASSWORD })
      .expect(422);
    await http()
      .post(RESET)
      .send({ email: user.email, code: second, newPassword: NEW_PASSWORD })
      .expect(204);
  });

  it('senha fora da política não consome o código', async () => {
    const user = await createUser(prisma);
    const code = await requestCode(user.email!);
    const weak = await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: 'curta' })
      .expect(422);
    expect(weak.body).toMatchObject({
      code: 'PASSWORD_POLICY',
      fields: [{ field: 'newPassword' }],
    });
    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(204);
  });

  it('desbloqueia a conta bloqueada por tentativas', async () => {
    const user = await createUser(prisma, {
      extra: { lockedUntil: new Date(Date.now() + 600_000), failedLogins: 3 },
    });
    const code = await requestCode(user.email!);
    await http()
      .post(RESET)
      .send({ email: user.email, code, newPassword: NEW_PASSWORD })
      .expect(204);
    await login(app, user.email!, NEW_PASSWORD);
  });

  it('valida o formato e e-mail sem pedido', async () => {
    await http()
      .post(RESET)
      .send({ email: 'a@teste.test', code: '12', newPassword: 'x' })
      .expect(400);
    await http()
      .post(RESET)
      .send({ email: 'sem-pedido@teste.test', code: '123456', newPassword: NEW_PASSWORD })
      .expect(422);
  });
});
