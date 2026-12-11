import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import { ClientScopeService, clientWhere } from '../../common/auth/client-scope';
import {
  addDays,
  daysBetween,
  EXPIRING_WINDOW_DAYS,
  fromIsoDate,
  todayIso,
  toIsoDate,
} from '../../common/validation/dates';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ChangesService, type ChangeView } from '../changes/changes.service';
import { protocol } from '../tickets/ticket-lifecycle';

/** Período do gráfico de chamados (design: "Últimos 30 dias"). */
export const DASHBOARD_PERIOD_DAYS = 30;
const LIST_SIZE = 5;

export interface DashboardView {
  periodDays: number;
  tickets: {
    /** Abertos agora (sem resolvido/fechado). */
    active: number;
    /** Na categoria "Aberto" (ainda sem atendimento). */
    open: number;
    /** Criados no período, por status atual. */
    byStatus: Array<{ id: string; name: string; color: string; category: string; count: number }>;
    periodTotal: number;
  };
  inventory: { assets: number; licensesExpiring: number };
  expiringLicenses: Array<{
    id: string;
    name: string;
    client: string;
    quantity: number;
    used: number;
    expiryDate: string;
    daysLeft: number;
  }>;
  /** H27: próximas GMUDs (não encerradas, janela ainda não terminou). */
  changes: {
    upcoming: ChangeView[];
    pending: number;
    week: number;
    weekAwaiting: number;
  };
  recentTickets: Array<{
    id: string;
    protocol: string;
    subject: string;
    client: string;
    assignee: string | null;
    updatedAt: string;
    status: { name: string; color: string; category: string };
  }>;
}

/** H14/H25: visão geral da operação, sempre no escopo de clientes do usuário. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
    private readonly changes: ChangesService,
  ) {}

  async view(user: AuthUser, now = new Date()): Promise<DashboardView> {
    const scope = await this.scopes.forUser(user);
    const tickets = clientWhere(scope) as Prisma.TicketWhereInput;
    const assets = clientWhere(scope) as Prisma.AssetWhereInput;
    const licenses = clientWhere(scope) as Prisma.LicenseWhereInput;
    const today = todayIso(now);
    const expiringWindow = {
      archivedAt: null,
      expiryDate: {
        gte: fromIsoDate(today),
        lte: fromIsoDate(addDays(today, EXPIRING_WINDOW_DAYS)),
      },
    };
    const since = new Date(now.getTime() - DASHBOARD_PERIOD_DAYS * 86_400_000);
    const activeCategories = { notIn: ['RESOLVED', 'CLOSED'] as Array<'RESOLVED' | 'CLOSED'> };

    const [
      active,
      open,
      grouped,
      statuses,
      assetCount,
      licensesExpiring,
      expiring,
      recent,
      changes,
    ] = await Promise.all([
      this.prisma.ticket.count({ where: { ...tickets, status: { category: activeCategories } } }),
      this.prisma.ticket.count({ where: { ...tickets, status: { category: 'OPEN' } } }),
      this.prisma.ticket.groupBy({
        by: ['statusId'],
        where: { ...tickets, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.ticketStatus.findMany({
        select: { id: true, name: true, color: true, category: true },
        orderBy: { position: 'asc' },
      }),
      this.prisma.asset.count({ where: { ...assets, archivedAt: null } }),
      this.prisma.license.count({ where: { ...licenses, ...expiringWindow } }),
      this.prisma.license.findMany({
        where: { ...licenses, ...expiringWindow },
        orderBy: [{ expiryDate: 'asc' }, { name: 'asc' }],
        take: LIST_SIZE,
        select: {
          id: true,
          name: true,
          quantity: true,
          expiryDate: true,
          client: { select: { name: true } },
          _count: { select: { assets: true } },
        },
      }),
      this.prisma.ticket.findMany({
        where: tickets,
        orderBy: [{ updatedAt: 'desc' }, { number: 'desc' }],
        take: LIST_SIZE,
        select: {
          id: true,
          number: true,
          subject: true,
          updatedAt: true,
          client: { select: { name: true } },
          assignee: { select: { name: true } },
          status: { select: { name: true, color: true, category: true } },
        },
      }),
      this.changes.upcoming(user, now, LIST_SIZE),
    ]);

    const counts = new Map(grouped.map((g) => [g.statusId, g._count._all]));
    const byStatus = statuses
      .map((s) => ({ ...s, count: counts.get(s.id) ?? 0 }))
      .filter((s) => s.count > 0);

    return {
      periodDays: DASHBOARD_PERIOD_DAYS,
      tickets: {
        active,
        open,
        byStatus,
        periodTotal: byStatus.reduce((sum, s) => sum + s.count, 0),
      },
      inventory: { assets: assetCount, licensesExpiring },
      expiringLicenses: expiring.map((l) => {
        const expiryDate = toIsoDate(l.expiryDate!);
        return {
          id: l.id,
          name: l.name,
          client: l.client.name,
          quantity: l.quantity,
          used: l._count.assets,
          expiryDate,
          daysLeft: daysBetween(today, expiryDate),
        };
      }),
      changes: {
        upcoming: changes.items,
        pending: changes.pending,
        week: changes.week,
        weekAwaiting: changes.weekAwaiting,
      },
      recentTickets: recent.map((t) => ({
        id: t.id,
        protocol: protocol(t.number),
        subject: t.subject,
        client: t.client.name,
        assignee: t.assignee?.name ?? null,
        updatedAt: t.updatedAt.toISOString(),
        status: t.status,
      })),
    };
  }
}
