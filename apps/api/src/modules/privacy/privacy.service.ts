import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

/** Nome exibido no lugar do titular (ADR-017). */
export function anonymizedName(id: string): string {
  return `Titular anonimizado #${id.slice(0, 8)}`;
}

/** H08 / ADR-017: anonimização do titular (irreversível). */
@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Requisitante em qualquer status, ou usuário interno já inativo/arquivado.
   * Remove nome, e-mail, telefone, senha e MFA; encerra sessões, convites e códigos.
   * A auditoria registra só o fato, sem os dados removidos.
   */
  async anonymize(
    actorId: string,
    userId: string,
    ip?: string,
  ): Promise<{ id: string; name: string; status: 'ANONYMIZED' }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    if (user.status === 'ANONYMIZED') {
      throw new UnprocessableEntityException({
        code: 'ALREADY_ANONYMIZED',
        message: 'Este titular já foi anonimizado.',
      });
    }
    if (user.id === actorId) {
      throw new UnprocessableEntityException({
        code: 'SELF_ANONYMIZE',
        message: 'Você não pode anonimizar a própria conta.',
      });
    }
    if (user.role !== 'REQUESTER' && user.status !== 'INACTIVE' && user.status !== 'ARCHIVED') {
      throw new UnprocessableEntityException({
        code: 'USER_STILL_ACTIVE',
        message: 'Inative ou arquive o usuário interno antes de anonimizar.',
      });
    }

    const name = anonymizedName(user.id);
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { userId } }),
      this.prisma.userToken.deleteMany({ where: { userId } }),
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.userClient.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        data: {
          name,
          email: null,
          phone: null,
          passwordHash: null,
          mfaSecretEnc: null,
          mfaEnabled: false,
          mfaRequired: false,
          mfaLastTimeStep: null,
          allClients: false,
          failedLogins: 0,
          lockedUntil: null,
          status: 'ANONYMIZED',
        },
      }),
    ]);
    await this.audit.record({
      actorId,
      actorType: 'USER',
      action: 'privacy.anonymized',
      entity: 'User',
      entityId: userId,
      ip,
      summary: { role: user.role },
    });
    return { id: userId, name, status: 'ANONYMIZED' };
  }
}
