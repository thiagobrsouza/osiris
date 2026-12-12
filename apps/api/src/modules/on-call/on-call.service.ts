import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { ListShiftsInput, ShiftInput } from './on-call.schemas';

const DAY = 86_400_000;
const INTERNAL_ROLES = ['ADMIN', 'MANAGER', 'ANALYST'] as const;

const shiftSelect = {
  id: true,
  startsAt: true,
  endsAt: true,
  notes: true,
  members: {
    select: { user: { select: { id: true, name: true, email: true, phone: true, role: true } } },
    orderBy: { user: { name: 'asc' as const } },
  },
} as const;

type ShiftRow = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  notes: string | null;
  members: {
    user: {
      id: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      role: string;
    };
  }[];
};

const toView = (row: ShiftRow) => ({
  id: row.id,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  notes: row.notes,
  members: row.members.map((m) => m.user),
});
export type ShiftView = ReturnType<typeof toView>;

/** H29: escala de plantão definida por gerente/admin; o painel mostra quem está de plantão agora. */
@Injectable()
export class OnCallService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Plantões que cruzam o intervalo (padrão: 7 dias atrás até 30 dias à frente) e os de agora. */
  async list(input: ListShiftsInput, now = new Date()) {
    const from = input.from ? new Date(input.from) : new Date(now.getTime() - 7 * DAY);
    const to = input.to ? new Date(input.to) : new Date(now.getTime() + 30 * DAY);
    const rows = await this.prisma.onCallShift.findMany({
      where: { startsAt: { lt: to }, endsAt: { gt: from } },
      select: shiftSelect,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const items = rows.map(toView);
    const current = rows.filter((r) => r.startsAt <= now && r.endsAt > now).map(toView);
    return { from: from.toISOString(), to: to.toISOString(), now: current, items };
  }

  /** Quem pode entrar na escala: usuários internos ativos. */
  memberOptions() {
    return this.prisma.user.findMany({
      where: { status: 'ACTIVE', role: { in: [...INTERNAL_ROLES] } },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(user: AuthUser, input: ShiftInput, ip?: string): Promise<ShiftView> {
    await this.assertMembers(input.memberIds);
    const row = await this.prisma.onCallShift.create({
      data: {
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        notes: input.notes ?? null,
        createdById: user.id,
        members: { create: input.memberIds.map((userId) => ({ userId })) },
      },
      select: shiftSelect,
    });
    await this.record(user, 'on_call.created', row.id, ip, input);
    return toView(row);
  }

  async update(user: AuthUser, id: string, input: ShiftInput, ip?: string): Promise<ShiftView> {
    await this.find(id);
    await this.assertMembers(input.memberIds);
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.onCallShiftMember.deleteMany({ where: { shiftId: id } });
      return tx.onCallShift.update({
        where: { id },
        data: {
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          notes: input.notes ?? null,
          members: { create: input.memberIds.map((userId) => ({ userId })) },
        },
        select: shiftSelect,
      });
    });
    await this.record(user, 'on_call.updated', id, ip, input);
    return toView(row);
  }

  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    await this.find(id);
    await this.prisma.onCallShift.delete({ where: { id } });
    await this.audit.record({
      actorId: user.id,
      action: 'on_call.deleted',
      entity: 'OnCallShift',
      entityId: id,
      ip,
    });
  }

  private async find(id: string) {
    const row = await this.prisma.onCallShift.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }

  private async assertMembers(ids: string[]): Promise<void> {
    const found = await this.prisma.user.count({
      where: { id: { in: ids }, status: 'ACTIVE', role: { in: [...INTERNAL_ROLES] } },
    });
    if (found !== ids.length) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: 'Revise os campos destacados.',
        fields: [{ field: 'memberIds', message: 'Escolha só usuários internos ativos.' }],
      });
    }
  }

  private record(
    user: AuthUser,
    action: string,
    id: string,
    ip: string | undefined,
    input: ShiftInput,
  ) {
    return this.audit.record({
      actorId: user.id,
      action,
      entity: 'OnCallShift',
      entityId: id,
      ip,
      summary: { startsAt: input.startsAt, endsAt: input.endsAt, members: input.memberIds.length },
    });
  }
}
