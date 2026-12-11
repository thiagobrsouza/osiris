import { RequestMethod, type INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../../config/env';
import { SessionService } from '../../modules/auth/session.service';
import { SESSION_COOKIE } from '../auth/cookies';
import { buildOpenApi } from './openapi';
import { ProblemFilter } from './problem.filter';

/** Configuração HTTP comum à aplicação real e aos testes. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  // Atrás do Caddy (rede interna do Docker): usa o IP real do cliente no rate limit e na auditoria.
  (app as NestExpressApplication).set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(helmet());
  app.use(cookieParser());
  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });
  app.useGlobalFilters(new ProblemFilter());
  app.enableShutdownHooks();

  // H21: documentação em /api/docs; em produção só para admin autenticado.
  if (config.NODE_ENV === 'production') app.use(['/api/docs'], adminOnly(app));
  SwaggerModule.setup('api/docs', app, () => buildOpenApi(app), {
    jsonDocumentUrl: 'api/docs/openapi.json',
    customSiteTitle: 'Osiris API',
  });
}

/** Barra quem não é admin com sessão completa (sem MFA pendente). */
function adminOnly(app: INestApplication) {
  const problem = (res: Response, status: number, code: string, message: string) =>
    res.status(status).type('application/problem+json').send(JSON.stringify({ code, message }));
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const check = token ? await app.get(SessionService).validate(token) : null;
    if (!check?.ok || check.auth.session.mfaPending) {
      problem(
        res,
        401,
        'UNAUTHENTICATED',
        'Entre no sistema como administrador para ver a documentação.',
      );
      return;
    }
    if (check.auth.user.role !== 'ADMIN') {
      problem(res, 403, 'FORBIDDEN', 'Só administradores veem a documentação da API.');
      return;
    }
    next();
  };
}
