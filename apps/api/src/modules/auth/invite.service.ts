import { Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import type { User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { randomToken, sha256 } from '../../common/security/crypto';
import { checkPasswordPolicy, hashPassword } from '../../common/security/password';
import { AuditService } from '../audit/audit.service';
import { Mailer } from '../notifications/mailer';
import { inviteEmail } from '../notifications/templates';
import { SettingsService } from '../settings/settings.service';

/** Validade do link de convite (H03). */
export const INVITE_HOURS = 72;

export const INVITE_INVALID = {
  code: 'INVITE_INVALID',
  message:
    'Este link de convite expirou ou já foi usado. Peça um novo convite a quem cadastrou você.',
};

@Injectable()
export class InviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Gera um novo link (o anterior deixa de valer) e envia o e-mail. */
  async send(
    user: Pick<User, 'id' | 'name' | 'email' | 'status'>,
    actorId: string | null,
    ip?: string,
  ): Promise<void> {
    if (user.status !== 'PENDING' || !user.email) {
      throw new UnprocessableEntityException({
        code: 'INVITE_NOT_ALLOWED',
        message: 'Só é possível enviar convite para quem ainda não ativou a conta.',
      });
    }
    const token = randomToken();
    await this.prisma.$transaction([
      this.prisma.userToken.deleteMany({ where: { userId: user.id, type: 'INVITE' } }),
      this.prisma.userToken.create({
        data: {
          userId: user.id,
          type: 'INVITE',
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + INVITE_HOURS * 60 * 60 * 1000),
        },
      }),
    ]);
    const link = `${this.config.APP_URL.replace(/\/$/, '')}/activate?token=${encodeURIComponent(token)}`;
    await this.mailer.send({
      to: user.email,
      ...inviteEmail({ name: user.name, link, expiresHours: INVITE_HOURS }),
    });
    await this.audit.record({
      actorId,
      action: 'user.invite_sent',
      entity: 'User',
      entityId: user.id,
      ip,
    });
  }

  private async findValid(token: string) {
    const record = await this.prisma.userToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (
      !record ||
      record.type !== 'INVITE' ||
      record.usedAt ||
      record.expiresAt.getTime() <= Date.now() ||
      record.user.status !== 'PENDING'
    ) {
      return null;
    }
    return record;
  }

  /** Para a tela de ativação mostrar o nome ou a mensagem de link expirado. */
  async check(
    token: string,
  ): Promise<{ valid: true; name: string; passwordMinLength: number } | { valid: false }> {
    const record = await this.findValid(token);
    if (!record) return { valid: false };
    const { passwordMinLength } = await this.settings.getSecurity();
    return { valid: true, name: record.user.name, passwordMinLength };
  }

  /** H03: define a senha e ativa a conta. Devolve o usuário ativado. */
  async accept(token: string, password: string, ip?: string): Promise<User> {
    const record = await this.findValid(token);
    if (!record) throw new UnprocessableEntityException(INVITE_INVALID);

    const { passwordMinLength } = await this.settings.getSecurity();
    const problem = checkPasswordPolicy(password, passwordMinLength);
    if (problem) {
      throw new UnprocessableEntityException({
        code: 'PASSWORD_POLICY',
        message: problem,
        fields: [{ field: 'password', message: problem }],
      });
    }

    const passwordHash = await hashPassword(password);
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          status: 'ACTIVE',
          failedLogins: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      }),
      this.prisma.userToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
    await this.audit.record({
      actorId: user.id,
      action: 'user.activated',
      entity: 'User',
      entityId: user.id,
      ip,
    });
    return user;
  }
}
