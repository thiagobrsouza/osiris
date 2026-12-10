import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { checkPasswordPolicy, hashPassword, verifyPassword } from '../../common/security/password';
import type { AuthUser } from '../../common/auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { SessionService, toAuthUser } from './session.service';

/** Meu perfil: dados e senha (T020/H04). */
@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  async update(
    user: AuthUser,
    input: { name?: string; phone?: string | null },
    ip?: string,
  ): Promise<AuthUser> {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { name: input.name, phone: input.phone },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'user.profile_updated',
      entity: 'User',
      entityId: user.id,
      ip,
      summary: { fields: Object.keys(input) },
    });
    return toAuthUser(updated);
  }

  /** Troca a senha e encerra as outras sessões abertas (a atual continua). */
  async changePassword(
    user: AuthUser,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
    ip?: string,
  ): Promise<void> {
    const stored = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!stored.passwordHash || !(await verifyPassword(stored.passwordHash, currentPassword))) {
      throw new UnprocessableEntityException({
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'Senha atual incorreta.',
        fields: [{ field: 'currentPassword', message: 'Senha atual incorreta.' }],
      });
    }
    const { passwordMinLength } = await this.settings.getSecurity();
    const problem = checkPasswordPolicy(newPassword, passwordMinLength);
    if (problem) {
      throw new UnprocessableEntityException({
        code: 'PASSWORD_POLICY',
        message: problem,
        fields: [{ field: 'newPassword', message: problem }],
      });
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    await this.sessions.revokeAllForUser(user.id, sessionId);
    await this.audit.record({
      actorId: user.id,
      action: 'user.password_changed',
      entity: 'User',
      entityId: user.id,
      ip,
    });
  }
}
