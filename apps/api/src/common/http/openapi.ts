import { RequestMethod, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { ModulesContainer } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { TOKEN_SCOPE, type ApiTokenScope } from '../auth/api-token-scope';
import { SESSION_COOKIE } from '../auth/cookies';
import { IS_PUBLIC } from '../auth/decorators';
import { REQUIRED_PERMISSIONS } from '../auth/permission.guard';
import { PERMISSIONS, type Permission } from '../auth/permissions';
import { ZodPipe } from './zod-pipe';

/** Rotas fora do prefixo /api (mesma lista do configureApp). */
export const UNPREFIXED = new Set(['/health', '/health/ready']);

const VERBS: Partial<Record<RequestMethod, string>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};
const SAFE = new Set(['get', 'head', 'options']);

export interface RouteInfo {
  path: string;
  method: string;
  isPublic: boolean;
  permissions: Permission[];
  tokenScope: ApiTokenScope | null;
  body: z.ZodType | null;
  query: z.ZodType | null;
  /** Recebe arquivo (multipart, campo `file`). */
  upload: boolean;
}

const asArray = (value: unknown): string[] =>
  value === undefined ? [''] : Array.isArray(value) ? (value as string[]) : [String(value)];

function joinPath(...parts: string[]): string {
  const path = `/${parts.join('/')}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  return path.replace(/:(\w+)/g, '{$1}');
}

/** Lê todas as rotas dos controllers registrados, com permissões, escopo de token e schemas zod. */
export function discoverRoutes(app: INestApplication): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      const proto = controller.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = proto[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const method = VERBS[Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod];
        const handlerPath = Reflect.getMetadata(PATH_METADATA, handler) as unknown;
        if (!method || handlerPath === undefined) continue;
        const meta = <V>(key: string): V | undefined =>
          (Reflect.getMetadata(key, handler) as V | undefined) ??
          (Reflect.getMetadata(key, controller) as V | undefined);
        const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) ?? {}) as Record<
          string,
          { pipes?: unknown[] }
        >;
        const schemaFor = (type: RouteParamtypes) => {
          const entry = Object.entries(args).find(([key]) => key.startsWith(`${type}:`))?.[1];
          const pipe = entry?.pipes?.find((p): p is ZodPipe<z.ZodType> => p instanceof ZodPipe);
          return pipe?.schema ?? null;
        };
        for (const base of asArray(Reflect.getMetadata(PATH_METADATA, controller))) {
          for (const sub of asArray(handlerPath)) {
            const raw = joinPath(base, sub);
            routes.push({
              path: UNPREFIXED.has(raw) ? raw : joinPath('api', raw),
              method,
              isPublic: meta<boolean>(IS_PUBLIC) ?? false,
              permissions: meta<Permission[]>(REQUIRED_PERMISSIONS) ?? [],
              tokenScope: meta<ApiTokenScope>(TOKEN_SCOPE) ?? null,
              body: schemaFor(RouteParamtypes.BODY),
              query: schemaFor(RouteParamtypes.QUERY),
              upload: Object.keys(args).some((key) => key.startsWith(`${RouteParamtypes.FILE}:`)),
            });
          }
        }
      }
    }
  }
  return routes;
}

function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  try {
    const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
      io: 'input',
      unrepresentable: 'any',
    }) as Record<string, unknown>;
    return rest;
  } catch {
    return { type: 'object' };
  }
}

const DESCRIPTION = `API REST do Osiris (chamados, inventário, GMUD e base de conhecimento).

**Autenticação**
- Navegador: cookie de sessão \`${SESSION_COOKIE}\` (POST /api/v1/auth/login). Métodos que alteram dados exigem o cabeçalho \`X-CSRF-Token\`.
- Integrações: \`Authorization: Bearer osr_…\` (token criado por um admin em Configurações › Tokens de API). Só as rotas marcadas com \`x-token-scope\` aceitam token; \`read\` vale apenas para GET.

**Erros** seguem \`application/problem+json\`: \`{ code, message, fields?: [{ field, message }] }\`. 401 sem login ou token inválido; 403 sem permissão ou fora do escopo do token; 404 também para registros de clientes fora do seu acesso.`;

/** H21 / T048: documento OpenAPI completo, com corpo e filtros de cada rota a partir do zod. */
export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Osiris API')
      .setDescription(DESCRIPTION)
      .setVersion('1.0.0')
      .addCookieAuth(
        SESSION_COOKIE,
        { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE },
        'session',
      )
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', description: 'Token de API (osr_…)' },
        'apiToken',
      )
      .build(),
  );
  for (const route of discoverRoutes(app)) {
    const operation = document.paths[route.path]?.[route.method as 'get'];
    if (!operation) continue;
    const notes: string[] = [];
    if (route.permissions.length) {
      const roles = [
        ...new Set(route.permissions.flatMap((p) => PERMISSIONS[p] as readonly string[])),
      ];
      notes.push(`Permissão: ${route.permissions.join(', ')} (perfis: ${roles.join(', ')}).`);
    }
    const tokenOk =
      route.tokenScope !== null && (route.tokenScope !== 'read' || SAFE.has(route.method));
    if (tokenOk) notes.push(`Aceita token de API com o escopo \`${route.tokenScope}\`.`);
    if (notes.length)
      operation.description = [operation.description, ...notes].filter(Boolean).join('\n\n');
    operation.security = route.isPublic
      ? []
      : [{ session: [] }, ...(tokenOk ? [{ apiToken: [] }] : [])];
    if (tokenOk)
      (operation as unknown as Record<string, unknown>)['x-token-scope'] = route.tokenScope;
    if (route.upload) {
      operation.requestBody = {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['file'],
              properties: { file: { type: 'string', format: 'binary' } },
            },
          },
        },
      };
    }
    if (route.body) {
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: jsonSchema(route.body) } },
      };
    }
    if (route.query) {
      const schema = jsonSchema(route.query) as {
        properties?: Record<string, Record<string, unknown>>;
        required?: string[];
      };
      const known = new Set((operation.parameters ?? []).map((p) => ('name' in p ? p.name : '')));
      operation.parameters = [
        ...(operation.parameters ?? []),
        ...Object.entries(schema.properties ?? {})
          .filter(([name]) => !known.has(name))
          .map(([name, property]) => ({
            name,
            in: 'query' as const,
            required: schema.required?.includes(name) ?? false,
            schema: property,
          })),
      ];
    }
  }
  return document;
}
