import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import QRCode from 'qrcode';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import type { User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decryptSecret,
  encryptSecret,
  hmacSha256,
  randomBytesCode,
} from '../../common/security/crypto';
import { verifyPassword } from '../../common/security/password';
import { createTotpSecret, totpUri, verifyTotp } from '../../common/security/totp';
import type { AuthUser } from '../../common/auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { SessionService, toAuthUser } from './session.service';

export const RECOVERY_CODE_COUNT = 10;
export const MFA_MAX_ATTEMPTS = 5;

const MFA_INVALID = {
  code: 'MFA_INVALID',
  message: 'Código inválido. Confira o app autenticador e tente de novo.',
};

/** H04: MFA por TOTP para usuários internos (ADR-007). */
@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private recoveryHash(userId: string, code: string): string {
    const normalized = code.replace(/[^a-z0-9]/gi, '').toLowerCase();
    return hmacSha256(`recovery:${userId}:${normalized}`, this.config.SESSION_SECRET);
  }

  private secretOf(user: User): string {
    return decryptSecret(user.mfaSecretEnc!, this.config.ENCRYPTION_KEY);
  }

  private async loadUser(id: string): Promise<User> {
    return this.prisma.user.findUniqueOrThrow({ where: { id } });
  }

  private assertInternal(user: Pick<User, 'role'>): void {
    if (user.role === 'REQUESTER') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'A verificação em duas etapas é só para a equipe interna.',
      });
    }
  }

  /** Passo 1: novo segredo (ainda não ativo) e QR code. Repetir gera outro segredo. */
  async setup(
    authUser: AuthUser,
  ): Promise<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }> {
    const user = await this.loadUser(authUser.id);
    this.assertInternal(user);
    if (user.mfaEnabled) {
      throw new UnprocessableEntityException({
        code: 'MFA_ALREADY_ENABLED',
        message: 'A verificação em duas etapas já está ativa.',
      });
    }
    const secret = createTotpSecret();
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaSecretEnc: new Uint8Array(encryptSecret(secret, this.config.ENCRYPTION_KEY)),
        mfaLastTimeStep: null,
      },
    });
    const otpauthUrl = totpUri(secret, user.email ?? user.name);
    return {
      secret,
      otpauthUrl,
      qrCodeDataUrl: await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 220 }),
    };
  }

  /** Passo 2: confirma com um código válido e recebe os códigos de recuperação (exibidos uma vez). */
  async enable(
    authUser: AuthUser,
    code: string,
    ip?: string,
  ): Promise<{ recoveryCodes: string[] }> {
    const user = await this.loadUser(authUser.id);
    this.assertInternal(user);
    if (user.mfaEnabled) {
      throw new UnprocessableEntityException({
        code: 'MFA_ALREADY_ENABLED',
        message: 'A verificação em duas etapas já está ativa.',
      });
    }
    if (!user.mfaSecretEnc) {
      throw new UnprocessableEntityException({
        code: 'MFA_SETUP_MISSING',
        message: 'Comece pela leitura do QR code.',
      });
    }
    const step = await verifyTotp(this.secretOf(user), code);
    if (step === null) throw new UnprocessableEntityException(MFA_INVALID);

    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () => randomBytesCode());
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map((c) => ({
          userId: user.id,
          codeHash: this.recoveryHash(user.id, c),
        })),
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { mfaEnabled: true, mfaLastTimeStep: step },
      }),
    ]);
    await this.audit.record({
      actorId: user.id,
      action: 'mfa.enabled',
      entity: 'User',
      entityId: user.id,
      ip,
    });
    return { recoveryCodes };
  }

  /** Confere código TOTP (anti-reuso) ou de recuperação (uso único). */
  private async checkSecondFactor(
    user: User,
    input: { code?: string; recoveryCode?: string },
  ): Promise<'totp' | 'recovery' | null> {
    if (input.code && user.mfaSecretEnc) {
      const step = await verifyTotp(this.secretOf(user), input.code, user.mfaLastTimeStep);
      if (step !== null) {
        await this.prisma.user.update({ where: { id: user.id }, data: { mfaLastTimeStep: step } });
        return 'totp';
      }
    }
    if (input.recoveryCode) {
      const used = await this.prisma.mfaRecoveryCode.updateMany({
        where: {
          userId: user.id,
          codeHash: this.recoveryHash(user.id, input.recoveryCode),
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });
      if (used.count === 1) return 'recovery';
    }
    return null;
  }

  /** H04: segunda etapa do login. 5 erros cancelam a tentativa (sessão revogada). */
  async verifyLogin(
    sessionId: string,
    userId: string,
    input: { code?: string; recoveryCode?: string },
    ip?: string,
  ): Promise<AuthUser> {
    const session = await this.prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    if (!session.mfaPending) {
      throw new UnprocessableEntityException({
        code: 'MFA_NOT_PENDING',
        message: 'Esta sessão já está verificada.',
      });
    }
    const user = await this.loadUser(userId);
    const method = await this.checkSecondFactor(user, input);

    if (!method) {
      const attempts = session.mfaAttempts + 1;
      if (attempts >= MFA_MAX_ATTEMPTS) {
        await this.sessions.revoke(session.id);
        await this.audit.record({
          actorId: user.id,
          action: 'auth.mfa_locked',
          entity: 'User',
          entityId: user.id,
          ip,
        });
        throw new UnauthorizedException({
          code: 'MFA_ATTEMPTS_EXCEEDED',
          message: 'Muitos códigos inválidos. Entre de novo com e-mail e senha.',
        });
      }
      await this.prisma.session.update({
        where: { id: session.id },
        data: { mfaAttempts: attempts },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'auth.mfa_failed',
        entity: 'User',
        entityId: user.id,
        ip,
        summary: { attempt: attempts },
      });
      throw new UnauthorizedException(MFA_INVALID);
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { mfaPending: false, mfaAttempts: 0 },
    });
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'auth.login',
      entity: 'User',
      entityId: user.id,
      ip,
      summary: { mfa: method },
    });
    return toAuthUser(updated);
  }

  /** H04: desativar exige senha atual e código válido. Bloqueado se o admin tornou o MFA obrigatório. */
  async disable(authUser: AuthUser, password: string, code: string, ip?: string): Promise<void> {
    const user = await this.loadUser(authUser.id);
    if (!user.mfaEnabled) {
      throw new UnprocessableEntityException({
        code: 'MFA_NOT_ENABLED',
        message: 'A verificação em duas etapas não está ativa.',
      });
    }
    if (user.mfaRequired) {
      throw new UnprocessableEntityException({
        code: 'MFA_REQUIRED_BY_ADMIN',
        message:
          'O administrador tornou a verificação em duas etapas obrigatória para a sua conta.',
      });
    }
    const passwordOk = !!user.passwordHash && (await verifyPassword(user.passwordHash, password));
    const factor = passwordOk
      ? await this.checkSecondFactor(user, { code, recoveryCode: code })
      : null;
    if (!passwordOk || !factor) {
      throw new UnprocessableEntityException({
        code: 'MFA_DISABLE_INVALID',
        message: 'Senha ou código inválido.',
      });
    }
    await this.clear(user.id);
    await this.audit.record({
      actorId: user.id,
      action: 'mfa.disabled',
      entity: 'User',
      entityId: user.id,
      ip,
    });
  }

  /** H04: o admin remove o MFA de um usuário interno (ação auditada). */
  async resetByAdmin(targetId: string, adminId: string, ip?: string): Promise<void> {
    await this.clear(targetId);
    await this.sessions.revokeAllForUser(targetId);
    await this.audit.record({
      actorId: adminId,
      action: 'mfa.reset',
      entity: 'User',
      entityId: targetId,
      ip,
    });
  }

  private async clear(userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        data: { mfaEnabled: false, mfaSecretEnc: null, mfaLastTimeStep: null },
      }),
    ]);
  }
}
