import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../../test/helpers/create-test-app';
import { PrismaService } from '../../prisma/prisma.service';

describe('HealthController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health responde ok sem prefixo /api', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('aplica cabeçalhos de segurança (helmet) e id de requisição', async () => {
    const response = await request(app.getHttpServer()).get('/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('rota inexistente responde no formato de erro único', async () => {
    const response = await request(app.getHttpServer()).get('/api/nao-existe').expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('GET /health/ready responde 503 quando o banco não responde', async () => {
    vi.spyOn(app.get(PrismaService), 'isReady').mockResolvedValueOnce(false);
    const response = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(response.body).toMatchObject({ code: 'DATABASE_UNAVAILABLE' });
  });

  it('GET /health/ready responde ok quando o banco responde', async () => {
    vi.spyOn(app.get(PrismaService), 'isReady').mockResolvedValueOnce(true);
    await request(app.getHttpServer()).get('/health/ready').expect(200, { status: 'ok' });
  });
});
