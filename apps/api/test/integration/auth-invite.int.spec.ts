import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, login } from '../helpers/factories';

const CHECK = '/api/v1/auth/invite/check';
const ACCEPT = '/api/v1/auth/invite/accept';
const NEW_PASSWORD = 'minha-senha-nova-forte';

describe('H03: convite e ativação de conta', () => {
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

  /** Envia o convite como admin e devolve o token do link recebido por e-mail. */
  async function invite(userId: string, email: string): Promise<string> {
    const admin = await createUser(prisma, { role: 'ADMIN' });
    const { agent, csrf } = await login(app, admin.email!);
    await agent.post(`/api/v1/users/${userId}/invite`).set('X-CSRF-Token', csrf).expect(204);
    const message = mailer.lastTo(email)!;
    return new URL(/http\S+/.exec(message.text)![0]).searchParams.get('token')!;
  }

  it('H03: convite chega por e-mail com link válido por 72 h', async () => {
    const pending = await createUser(prisma, {
      role: 'ANALYST',
      status: 'PENDING',
      name: 'Nova Analista',
    });
    const token = await invite(pending.id, pending.email!);

    const message = mailer.lastTo(pending.email!)!;
    expect(message.subject).toBe('Seu acesso ao Osiris');
    expect(message.text).toContain('http://localhost:3000/activate?token=');
    const stored = await prisma.userToken.findFirstOrThrow({
      where: { userId: pending.id, type: 'INVITE' },
    });
    expect(stored.tokenHash).not.toBe(token);
    const hours = (stored.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71.9);
    expect(hours).toBeLessThanOrEqual(72);

    const check = await http().post(CHECK).send({ token }).expect(200);
    expect(check.body).toEqual({ valid: true, name: 'Nova Analista', passwordMinLength: 12 });
    expect(
      await prisma.auditLog.count({ where: { action: 'user.invite_sent', entityId: pending.id } }),
    ).toBe(1);
  });

  it('H03: senha dentro da política ativa a conta e já entra no sistema', async () => {
    const pending = await createUser(prisma, { role: 'REQUESTER', status: 'PENDING' });
    const token = await invite(pending.id, pending.email!);

    const weak = await http().post(ACCEPT).send({ token, password: 'curta' }).expect(422);
    expect(weak.body).toMatchObject({ code: 'PASSWORD_POLICY', fields: [{ field: 'password' }] });

    const agent = request.agent(app.getHttpServer());
    const response = await agent.post(ACCEPT).send({ token, password: NEW_PASSWORD }).expect(200);
    expect(response.body.user).toMatchObject({ id: pending.id, status: 'ACTIVE' });
    await agent.get('/api/v1/auth/me').expect(200);

    // A nova senha funciona no login normal.
    await login(app, pending.email!, NEW_PASSWORD);
    expect(
      await prisma.auditLog.count({ where: { action: 'user.activated', entityId: pending.id } }),
    ).toBe(1);
  });

  it('H03: link já usado não vale de novo', async () => {
    const pending = await createUser(prisma, { status: 'PENDING' });
    const token = await invite(pending.id, pending.email!);
    await http().post(ACCEPT).send({ token, password: NEW_PASSWORD }).expect(200);
    const reused = await http().post(ACCEPT).send({ token, password: NEW_PASSWORD }).expect(422);
    expect(reused.body.code).toBe('INVITE_INVALID');
    expect((await http().post(CHECK).send({ token }).expect(200)).body).toEqual({ valid: false });
  });

  it('H03: link expirado mostra a mensagem', async () => {
    const pending = await createUser(prisma, { status: 'PENDING' });
    const token = await invite(pending.id, pending.email!);
    await prisma.userToken.updateMany({
      where: { userId: pending.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const response = await http().post(ACCEPT).send({ token, password: NEW_PASSWORD }).expect(422);
    expect(response.body.message).toContain('expirou');
    expect((await http().post(CHECK).send({ token: 'token-inexistente-123' })).body).toEqual({
      valid: false,
    });
  });

  it('H03: reenviar convite invalida o link anterior', async () => {
    const pending = await createUser(prisma, { status: 'PENDING' });
    const first = await invite(pending.id, pending.email!);
    const second = await invite(pending.id, pending.email!);
    expect(second).not.toBe(first);
    await http().post(ACCEPT).send({ token: first, password: NEW_PASSWORD }).expect(422);
    await http().post(ACCEPT).send({ token: second, password: NEW_PASSWORD }).expect(200);
  });

  it('H03: respeita o tamanho mínimo configurado', async () => {
    await prisma.setting.update({
      where: { key: 'security' },
      data: { value: { passwordMinLength: 20 } },
    });
    const pending = await createUser(prisma, { status: 'PENDING' });
    const token = await invite(pending.id, pending.email!);
    expect((await http().post(CHECK).send({ token })).body.passwordMinLength).toBe(20);
    await http()
      .post(ACCEPT)
      .send({ token, password: 'x'.repeat(19) })
      .expect(422);
    await http()
      .post(ACCEPT)
      .send({ token, password: 'x'.repeat(20) })
      .expect(200);
  });

  it('não reenvia convite para quem já ativou', async () => {
    const admin = await createUser(prisma, { role: 'ADMIN' });
    const active = await createUser(prisma);
    const { agent, csrf } = await login(app, admin.email!);
    const response = await agent
      .post(`/api/v1/users/${active.id}/invite`)
      .set('X-CSRF-Token', csrf)
      .expect(422);
    expect(response.body.code).toBe('INVITE_NOT_ALLOWED');
  });

  describe('quem pode reenviar', () => {
    it('analista reenvia para requisitante de cliente associado; fora do escopo é 404', async () => {
      const mine = await createClient(prisma);
      const other = await createClient(prisma);
      const analyst = await createUser(prisma, { role: 'ANALYST', allClients: false });
      await prisma.userClient.create({ data: { userId: analyst.id, clientId: mine.id } });
      const inScope = await createUser(prisma, {
        role: 'REQUESTER',
        status: 'PENDING',
        clientId: mine.id,
      });
      const outOfScope = await createUser(prisma, {
        role: 'REQUESTER',
        status: 'PENDING',
        clientId: other.id,
      });

      const { agent, csrf } = await login(app, analyst.email!);
      await agent.post(`/api/v1/users/${inScope.id}/invite`).set('X-CSRF-Token', csrf).expect(204);
      await agent
        .post(`/api/v1/users/${outOfScope.id}/invite`)
        .set('X-CSRF-Token', csrf)
        .expect(404);
      expect(mailer.lastTo(outOfScope.email!)).toBeUndefined();
    });

    it('gerente e analista não reenviam convite de usuário interno (404)', async () => {
      const internal = await createUser(prisma, { role: 'ANALYST', status: 'PENDING' });
      for (const role of ['MANAGER', 'ANALYST'] as const) {
        const actor = await createUser(prisma, { role });
        const { agent, csrf } = await login(app, actor.email!);
        await agent
          .post(`/api/v1/users/${internal.id}/invite`)
          .set('X-CSRF-Token', csrf)
          .expect(404);
      }
    });

    it('requisitante não reenvia convites (403) e id inexistente é 404', async () => {
      const client = await createClient(prisma);
      const requester = await createUser(prisma, { role: 'REQUESTER', clientId: client.id });
      const { agent, csrf } = await login(app, requester.email!);
      await agent
        .post(`/api/v1/users/${requester.id}/invite`)
        .set('X-CSRF-Token', csrf)
        .expect(403);

      const admin = await createUser(prisma, { role: 'ADMIN' });
      const asAdmin = await login(app, admin.email!);
      await asAdmin.agent
        .post('/api/v1/users/00000000-0000-4000-8000-000000000000/invite')
        .set('X-CSRF-Token', asAdmin.csrf)
        .expect(404);
    });
  });
});
