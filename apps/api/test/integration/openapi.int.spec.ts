import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { SESSION_COOKIE } from '../../src/common/auth/cookies';
import { discoverRoutes } from '../../src/common/http/openapi';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createUser, TEST_PASSWORD } from '../helpers/factories';

type Operation = {
  description?: string;
  security?: Array<Record<string, string[]>>;
  requestBody?: {
    content: Record<string, { schema: { properties?: Record<string, unknown> } }>;
  };
  parameters?: Array<{ name: string; in: string }>;
  'x-token-scope'?: string;
};
type Doc = {
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, unknown> };
};

describe('T048: OpenAPI completo; em produção só para admin', () => {
  let app: INestApplication;
  let prodApp: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    prodApp = await createTestApp({ NODE_ENV: 'production' });
  });
  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    await Promise.all([app.close(), prodApp.close()]);
    await prisma.$disconnect();
  });

  it('documenta todas as rotas, com corpo, filtros, permissões e escopo de token', async () => {
    const doc = (await request(app.getHttpServer()).get('/api/docs/openapi.json').expect(200))
      .body as Doc;
    const routes = discoverRoutes(app);
    expect(routes.length).toBeGreaterThan(100);
    const missing = routes
      .filter((r) => !doc.paths[r.path]?.[r.method])
      .map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
    expect(Object.keys(doc.components.securitySchemes).sort()).toEqual(['apiToken', 'session']);

    const kbCreate = doc.paths['/api/v1/kb']!.post!;
    expect(
      Object.keys(kbCreate.requestBody!.content['application/json']!.schema.properties!),
    ).toEqual(expect.arrayContaining(['title', 'contentMd', 'category', 'tags']));
    const upload = doc.paths['/api/v1/imports/requesters']!.post!;
    expect(upload.requestBody!.content['multipart/form-data']!.schema.properties).toEqual({
      file: { type: 'string', format: 'binary' },
    });
    expect(doc.paths['/api/v1/kb']!.get!.parameters!.map((p) => p.name)).toEqual(
      expect.arrayContaining(['search', 'category', 'tag', 'page', 'pageSize']),
    );
    expect(doc.paths['/api/v1/kb/{id}']!.delete!.description).toContain(
      'Permissão: kb:delete (perfis: ADMIN, MANAGER).',
    );

    const tickets = doc.paths['/api/v1/tickets']!;
    expect(tickets.get!['x-token-scope']).toBe('read');
    expect(tickets.post!['x-token-scope']).toBe('tickets:write');
    expect(tickets.post!.security).toEqual([{ session: [] }, { apiToken: [] }]);
    const remove = doc.paths['/api/v1/tickets/{id}']!.delete!;
    expect(remove['x-token-scope']).toBeUndefined();
    expect(remove.security).toEqual([{ session: [] }]);
    expect(doc.paths['/api/v1/auth/login']!.post!.security).toEqual([]);
    expect(doc.paths['/health']!.get).toBeDefined();
  });

  it('em produção: sem login 401, não-admin 403, admin vê', async () => {
    const sessionOf = async (role: 'ADMIN' | 'MANAGER') => {
      const user = await createUser(prisma, { role });
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: TEST_PASSWORD })
        .expect(200);
      const cookie = ([] as string[])
        .concat(res.headers['set-cookie'] ?? [])
        .find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
      return cookie.split(';')[0]!;
    };
    const server = prodApp.getHttpServer();
    const anonymous = await request(server).get('/api/docs/openapi.json').expect(401);
    expect(anonymous.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    await request(server).get('/api/docs').expect(401);
    await request(server)
      .get('/api/docs/openapi.json')
      .set('Cookie', await sessionOf('MANAGER'))
      .expect(403);
    const admin = await sessionOf('ADMIN');
    const doc = await request(server)
      .get('/api/docs/openapi.json')
      .set('Cookie', admin)
      .expect(200);
    expect(doc.body.info.title).toBe('Osiris API');
    await request(server)
      .get('/api/docs')
      .set('Cookie', admin)
      .expect((res) => {
        expect([200, 301]).toContain(res.status);
      });
  });
});
