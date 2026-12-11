import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Prisma, PrismaClient, Role, UserStatus } from '../../src/generated/prisma/client';
import { hashPassword } from '../../src/common/security/password';
import { CSRF_COOKIE } from '../../src/common/auth/cookies';
import { withCnpjCheckDigits } from '../../src/common/validation/cnpj';

export const TEST_PASSWORD = 'senha-de-teste-segura';

let counter = 0;
let cachedHash: Promise<string> | undefined;

export interface UserOptions {
  role?: Role;
  status?: UserStatus;
  email?: string;
  name?: string;
  clientId?: string | null;
  allClients?: boolean;
  extra?: Partial<Prisma.UserUncheckedCreateInput>;
}

export async function createUser(prisma: PrismaClient, options: UserOptions = {}) {
  counter += 1;
  cachedHash ??= hashPassword(TEST_PASSWORD);
  return prisma.user.create({
    data: {
      name: options.name ?? `Usuário ${counter}`,
      email: (options.email ?? `usuario${counter}@teste.test`).toLowerCase(),
      role: options.role ?? 'ANALYST',
      status: options.status ?? 'ACTIVE',
      passwordHash: await cachedHash,
      clientId: options.clientId ?? null,
      allClients: options.allClients ?? options.role !== 'REQUESTER',
      ...options.extra,
    },
  });
}

export async function createClient(prisma: PrismaClient, name?: string) {
  counter += 1;
  name ??= `Cliente ${counter}`;
  const base = String(10_000_000 + counter).padStart(8, '0');
  return prisma.client.create({ data: { name, cnpj: withCnpjCheckDigits(`${base}0001`) } });
}

/** Lê o valor de um cookie a partir dos cabeçalhos Set-Cookie. */
export function cookieValue(
  setCookie: string[] | string | undefined,
  name: string,
): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const line = list.find((c) => c.startsWith(`${name}=`));
  return line ? decodeURIComponent(line.split(';')[0]!.slice(name.length + 1)) : undefined;
}

/** Agente HTTP logado: guarda os cookies e manda o X-CSRF-Token nas escritas. */
export interface LoggedAgent {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  body: Record<string, unknown>;
}

export async function login(
  app: INestApplication,
  email: string,
  password = TEST_PASSWORD,
): Promise<LoggedAgent> {
  const agent = request.agent(app.getHttpServer());
  const response = await agent.post('/api/v1/auth/login').send({ email, password });
  if (response.status !== 200) {
    throw new Error(`Login falhou (${response.status}): ${JSON.stringify(response.body)}`);
  }
  const csrf = cookieValue(response.headers['set-cookie'], CSRF_COOKIE) ?? '';
  return { agent, csrf, body: response.body as Record<string, unknown> };
}

/** Agente logado com o cabeçalho CSRF já aplicado nas escritas. */
export function withCsrf({ agent, csrf }: LoggedAgent) {
  return {
    get: (path: string) => agent.get(path),
    post: (path: string) => agent.post(path).set('X-CSRF-Token', csrf),
    patch: (path: string) => agent.patch(path).set('X-CSRF-Token', csrf),
    put: (path: string) => agent.put(path).set('X-CSRF-Token', csrf),
    delete: (path: string) => agent.delete(path).set('X-CSRF-Token', csrf),
  };
}

/** Atalho: cria o usuário e devolve o agente logado com CSRF. */
export async function loginAs(
  app: INestApplication,
  prisma: PrismaClient,
  options: UserOptions = {},
) {
  const user = await createUser(prisma, options);
  return { user, agent: withCsrf(await login(app, user.email!)) };
}
