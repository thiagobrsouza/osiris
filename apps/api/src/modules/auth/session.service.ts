import { Injectable } from '@nestjs/common';
import type { User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { randomToken, sha256 } from '../../common/security/crypto';
import type { AuthContext, AuthUser } from '../../common/auth/auth.types';
import { SettingsService } from '../settings/settings.service';

/** Duração máxima de uma sessão, mesmo com uso contínuo. */
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
/** Evita gravar no banco a cada requisição. */
const TOUCH_INTERVAL_MS = 60 * 1000;

export type SessionCheck =
  { ok: true; auth: AuthContext } | { ok: false; reason: 'INVALID' | 'EXPIRED' };

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    clientId: user.clientId,
    allClients: user.allClients,
    mfaEnabled: user.mfaEnabled,
    mfaRequired: user.mfaRequired,
  };
}

/** Sessões opacas em banco (ADR-006): o cookie leva o token, o banco guarda o hash. */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async create(
    userId: string,
    options: { mfaPending: boolean; ip?: string; userAgent?: string },
  ): Promise<{ token: string; id: string }> {
    const token = randomToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256(token),
        mfaPending: options.mfaPending,
        ip: options.ip,
        userAgent: options.userAgent?.slice(0, 300),
        expiresAt: new Date(Date.now() + SESSION_ABSOLUTE_MS),
      },
    });
    return { token, id: session.id };
  }

  /** Confere o token, a validade, a inatividade e o status do usuário; renova o "visto por último". */
  async validate(token: string): Promise<SessionCheck> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!session) return { ok: false, reason: 'INVALID' };

    const now = Date.now();
    const { sessionIdleMinutes } = await this.settings.getSecurity();
    const idle = now - session.lastSeenAt.getTime() > sessionIdleMinutes * 60 * 1000;
    if (idle || session.expiresAt.getTime() <= now) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return { ok: false, reason: 'EXPIRED' };
    }
    if (session.user.status !== 'ACTIVE') {
      await this.revokeAllForUser(session.userId);
      return { ok: false, reason: 'INVALID' };
    }
    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: new Date(now) },
      });
    }
    return {
      ok: true,
      auth: {
        user: toAuthUser(session.user),
        session: { id: session.id, mfaPending: session.mfaPending },
      },
    };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    });
  }
}
