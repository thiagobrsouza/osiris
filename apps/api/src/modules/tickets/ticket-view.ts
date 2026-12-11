import type { Prisma, TicketStatusCategory } from '../../generated/prisma/client';
import { elapsedSeconds, protocol } from './ticket-lifecycle';

export const statusSelect = { id: true, name: true, color: true, category: true } as const;
const person = { select: { id: true, name: true } } as const;

export const ticketSelect = {
  id: true,
  number: true,
  clientId: true,
  subject: true,
  description: true,
  priority: true,
  version: true,
  assetId: true,
  createdAt: true,
  lastActivityAt: true,
  resolvedAt: true,
  closedAt: true,
  resolutionSeconds: true,
  openPeriodStartedAt: true,
  status: { select: statusSelect },
  client: { select: { id: true, name: true } },
  requester: person,
  assignee: person,
} satisfies Prisma.TicketSelect;

export type TicketRow = Prisma.TicketGetPayload<{ select: typeof ticketSelect }>;

export interface TicketView {
  id: string;
  number: number;
  protocol: string;
  subject: string;
  description: string;
  priority: TicketRow['priority'];
  version: number;
  status: { id: string; name: string; color: string; category: TicketStatusCategory };
  client: { id: string; name: string };
  requester: { id: string; name: string };
  assignee: { id: string; name: string } | null;
  assetId: string | null;
  createdAt: Date;
  lastActivityAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
  /** H16: total até agora (aberto) ou até a resolução. */
  resolution: { seconds: number; running: boolean };
}

export function toTicketView(row: TicketRow, now = new Date()): TicketView {
  const { openPeriodStartedAt, resolutionSeconds, clientId: _clientId, ...rest } = row;
  return {
    ...rest,
    protocol: protocol(row.number),
    resolution: {
      seconds: elapsedSeconds({ resolutionSeconds, openPeriodStartedAt }, now),
      running: openPeriodStartedAt !== null,
    },
  };
}

export const eventSelect = {
  id: true,
  type: true,
  channel: true,
  body: true,
  changes: true,
  createdAt: true,
  author: { select: { id: true, name: true, role: true } },
} satisfies Prisma.TicketEventSelect;

export type TicketEventView = Prisma.TicketEventGetPayload<{ select: typeof eventSelect }>;
