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
import { SessionService } from '../../modules/auth/session.service';
import { safeEqual } from '../security/crypto';
import { CSRF_HEADER, SESSION_COOKIE, csrfTokenFor } from './cookies';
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
}
