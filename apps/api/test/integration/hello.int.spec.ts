import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../prisma/seed';
import { WELCOME_SETTING_KEY } from '../../src/modules/system/system.constants';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';

describe('Olá mundo de ponta a ponta (API → banco)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('GET /api/v1/hello devolve a mensagem gravada pelo seed', async () => {
    await seed(prisma, { sampleData: false });
    const response = await request(app.getHttpServer()).get('/api/v1/hello').expect(200);
    expect(response.body).toEqual({
      message: 'Osiris conectado ao banco de dados.',
      database: 'ok',
    });
  });

  it('seed é idempotente', async () => {
    await seed(prisma, { sampleData: false });
    await seed(prisma, { sampleData: false });
    expect(await prisma.setting.count({ where: { key: WELCOME_SETTING_KEY } })).toBe(1);
  });

  it('sem seed responde 404 com orientação', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/hello').expect(404);
    expect(response.body).toMatchObject({ code: 'SEED_MISSING' });
  });

  it('GET /health/ready confirma o banco', async () => {
    await request(app.getHttpServer()).get('/health/ready').expect(200, { status: 'ok' });
  });
});
