import type { TicketEvent, TicketView } from '@/features/tickets/types';

export interface PortalTicketPage {
  items: TicketView[];
  page: number;
  pageSize: number;
  total: number;
  totals: { active: number; waiting: number; resolved: number };
}

export interface PortalTicketDetail extends TicketView {
  events: TicketEvent[];
  reopenUntil: string | null;
  canReopen: boolean;
}

export const PORTAL_TICKETS_KEY = ['portal-tickets'] as const;
