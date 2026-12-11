import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { ApiTokensService } from '../../modules/api-tokens/api-tokens.service';
import { SessionService } from '../../modules/auth/session.service';
import { safeEqual } from '../security/crypto';
import { CSRF_HEADER, SESSION_COOKIE, csrfTokenFor } from './cookies';
import { TOKEN_SCOPE, type ApiTokenScope } from './api-token-scope';
import { ALLOW_MFA_PENDING, ALLOW_MFA_SETUP, IS_PUBLIC } from './decorators';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Guard global: toda rota exige sessão, exceto as marcadas com @Public().
 * Confere CSRF em métodos que alteram dados, etapa de MFA e MFA obrigatório.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly tokens: ApiTokensService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private flag(key: string, context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean>(key, [context.getHandler(), context.getClass()]) ??
      false
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http' || this.flag(IS_PUBLIC, context)) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const authorization = req.get('authorization');
    if (authorization?.toLowerCase().startsWith('bearer ')) {
      return this.viaApiToken(req, authorization.slice(7).trim(), context);
    }
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Entre no sistema para continuar.',
      });
    }

    const check = await this.sessions.validate(token);
    if (!check.ok) {
      throw new UnauthorizedException(
        check.reason === 'EXPIRED'
          ? { code: 'SESSION_EXPIRED', message: 'Sua sessão expirou. Entre de novo.' }
          : { code: 'UNAUTHENTICATED', message: 'Entre no sistema para continuar.' },
      );
    }

    if (!SAFE_METHODS.has(req.method)) {
      const header = req.get(CSRF_HEADER) ?? '';
      if (!safeEqual(header, csrfTokenFor(token, this.config))) {
        throw new ForbiddenException({
          code: 'CSRF_INVALID',
          message: 'Requisição recusada por segurança. Recarregue a página e tente de novo.',
        });
      }
    }

    const { user, session } = check.auth;
    if (session.mfaPending && !this.flag(ALLOW_MFA_PENDING, context)) {
      throw new UnauthorizedException({
        code: 'MFA_REQUIRED',
        message: 'Informe o código de verificação.',
      });
    }
    if (
      !session.mfaPending &&
      user.mfaRequired &&
      !user.mfaEnabled &&
      !this.flag(ALLOW_MFA_SETUP, context)
    ) {
      throw new ForbiddenException({
        code: 'MFA_SETUP_REQUIRED',
        message: 'Configure a verificação em duas etapas para continuar.',
      });
    }

    req.auth = check.auth;
    return true;
  }

  /** H21: integrações usam `Authorization: Bearer`; sem cookie, logo sem CSRF. */
  private async viaApiToken(
    req: Request,
    raw: string,
    context: ExecutionContext,
  ): Promise<boolean> {
    const user = await this.tokens.authenticate(raw);
    if (!user?.apiToken) {
      throw new UnauthorizedException({
        code: 'TOKEN_INVALID',
        message: 'Token de API inválido, expirado ou revogado.',
      });
    }
    const scope = this.reflector.getAllAndOverride<ApiTokenScope | undefined>(TOKEN_SCOPE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!scope || (scope === 'read' && !SAFE_METHODS.has(req.method))) {
      throw new ForbiddenException({
        code: 'TOKEN_FORBIDDEN',
        message: 'Esta rota não aceita token de API.',
      });
    }
    if (!user.apiToken.scopes.includes(scope)) {
      throw new ForbiddenException({
        code: 'TOKEN_SCOPE',
        message: `O token não tem o escopo "${scope}".`,
      });
    }
    await this.tokens.recordUse(
      user.apiToken.id,
      req.method,
      req.originalUrl.split('?')[0] ?? req.path,
      req.ip,
    );
    req.auth = { user, session: { id: user.id, mfaPending: false } };
    return true;
  }
}
