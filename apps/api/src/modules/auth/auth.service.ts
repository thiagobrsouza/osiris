import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { verifyAgainstDummy, verifyPassword } from '../../common/security/password';
import type { AuthUser } from '../../common/auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { SessionService, toAuthUser } from './session.service';

export const INVALID_CREDENTIALS = 'E-mail ou senha inválidos.';

export interface RequestInfo {
  ip?: string;
  userAgent?: string;
}

export type LoginResult =
  | { sessionToken: string; mfaRequired: false; user: AuthUser }
  | { sessionToken: string; mfaRequired: true };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** H01: login com e-mail e senha, bloqueio após falhas seguidas e mensagem genérica. */
  async login(email: string, password: string, info: RequestInfo): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });

    if (!user || !user.passwordHash || user.status !== 'ACTIVE') {
      await verifyAgainstDummy(password); // mesmo tempo de resposta
      if (user) {
        await this.audit.record({
          actorId: user.id,
          action: 'auth.login_failed',
          entity: 'User',
          entityId: user.id,
          ip: info.ip,
          summary: { reason: `status:${user.status}` },
        });
      }
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: INVALID_CREDENTIALS,
      });
    }

    const security = await this.settings.getSecurity();
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      await this.audit.record({
        actorId: user.id,
        action: 'auth.login_blocked',
        entity: 'User',
        entityId: user.id,
        ip: info.ip,
      });
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: `Muitas tentativas sem sucesso. Aguarde ${security.lockMinutes} minutos e tente de novo, ou redefina a senha.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!(await verifyPassword(user.passwordHash, password))) {
      const updated = await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: { increment: 1 } },
      });
      const locked = updated.failedLogins >= security.maxLoginAttempts;
      if (locked) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLogins: 0,
            lockedUntil: new Date(Date.now() + security.lockMinutes * 60 * 1000),
          },
        });
      }
      await this.audit.record({
        actorId: user.id,
        action: locked ? 'auth.account_locked' : 'auth.login_failed',
        entity: 'User',
        entityId: user.id,
        ip: info.ip,
        summary: { reason: 'password', attempt: updated.failedLogins },
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: INVALID_CREDENTIALS,
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLogins: 0,
        lockedUntil: null,
        ...(user.mfaEnabled ? {} : { lastLoginAt: new Date() }),
      },
    });
    const session = await this.sessions.create(user.id, {
      mfaPending: user.mfaEnabled,
      ip: info.ip,
      userAgent: info.userAgent,
    });
    await this.audit.record({
      actorId: user.id,
      action: user.mfaEnabled ? 'auth.password_ok_mfa_pending' : 'auth.login',
      entity: 'User',
      entityId: user.id,
      ip: info.ip,
    });

    return user.mfaEnabled
      ? { sessionToken: session.token, mfaRequired: true }
      : { sessionToken: session.token, mfaRequired: false, user: toAuthUser(user) };
  }

  /** H01: "Sair" revoga a sessão no servidor. */
  async logout(sessionId: string, userId: string, ip?: string): Promise<void> {
    await this.sessions.revoke(sessionId);
    await this.audit.record({
      actorId: userId,
      action: 'auth.logout',
      entity: 'User',
      entityId: userId,
      ip,
    });
  }
}
