import { Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PrismaService } from '../../prisma/prisma.service';
import { hmacSha256, randomDigits, safeEqual } from '../../common/security/crypto';
import { checkPasswordPolicy, hashPassword } from '../../common/security/password';
import { AuditService } from '../audit/audit.service';
import { Mailer } from '../notifications/mailer';
import { passwordResetEmail } from '../notifications/templates';
import { SettingsService } from '../settings/settings.service';
import { normalizeEmail } from './auth.service';
import { SessionService } from './session.service';

/** H02: código de 6 dígitos, uso único, 15 minutos, invalidado após 5 erros. */
export const RESET_CODE_MINUTES = 15;
export const RESET_MAX_ATTEMPTS = 5;

export const CODE_INVALID = {
  code: 'RESET_CODE_INVALID',
  message: 'Código inválido ou expirado. Peça um novo código.',
};

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** HMAC com o segredo do servidor: o código tem pouca entropia e não pode ser descoberto pelo banco. */
  private codeHash(userId: string, code: string): string {
    return hmacSha256(`reset:${userId}:${code}`, this.config.SESSION_SECRET);
  }

  /** Sempre "sucesso" para quem pede: não revela se o e-mail existe. */
  async request(email: string, ip?: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    if (!user || user.status !== 'ACTIVE' || !user.email) return;

    const code = randomDigits(6);
    await this.prisma.$transaction([
      this.prisma.userToken.deleteMany({ where: { userId: user.id, type: 'PASSWORD_RESET' } }),
      this.prisma.userToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash: this.codeHash(user.id, code),
          expiresAt: new Date(Date.now() + RESET_CODE_MINUTES * 60 * 1000),
        },
      }),
    ]);
    await this.mailer.send({
      to: user.email,
      ...passwordResetEmail({ name: user.name, code, minutes: RESET_CODE_MINUTES }),
    });
    await this.audit.record({
      actorId: user.id,
      action: 'auth.password_reset_requested',
      entity: 'User',
      entityId: user.id,
      ip,
    });
  }

  /** Confere o código, aplica a nova senha e revoga todas as sessões. */
  async reset(email: string, code: string, newPassword: string, ip?: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    const token =
      user && user.status === 'ACTIVE'
        ? await this.prisma.userToken.findFirst({
            where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null },
            orderBy: { createdAt: 'desc' },
          })
        : null;
    if (!user || !token || token.expiresAt.getTime() <= Date.now()) {
      throw new UnprocessableEntityException(CODE_INVALID);
    }

    if (!safeEqual(token.tokenHash, this.codeHash(user.id, code))) {
      const attempts = token.attempts + 1;
      await this.prisma.userToken.update({
        where: { id: token.id },
        data: { attempts, ...(attempts >= RESET_MAX_ATTEMPTS ? { usedAt: new Date() } : {}) },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'auth.password_reset_failed',
        entity: 'User',
        entityId: user.id,
        ip,
        summary: { attempt: attempts },
      });
      throw new UnprocessableEntityException(CODE_INVALID);
    }

    const { passwordMinLength } = await this.settings.getSecurity();
    const problem = checkPasswordPolicy(newPassword, passwordMinLength);
    if (problem) {
      // O código continua valendo: a pessoa só precisa escolher outra senha.
      throw new UnprocessableEntityException({
        code: 'PASSWORD_POLICY',
        message: problem,
        fields: [{ field: 'newPassword', message: problem }],
      });
    }

    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLogins: 0, lockedUntil: null },
      }),
      this.prisma.userToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
    ]);
    await this.sessions.revokeAllForUser(user.id);
    await this.audit.record({
      actorId: user.id,
      action: 'auth.password_reset',
      entity: 'User',
      entityId: user.id,
      ip,
    });
  }
}
