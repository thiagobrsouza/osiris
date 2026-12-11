import type { TicketCategory } from '@/features/tickets/types';

export interface AdminTicketStatus {
  id: string;
  name: string;
  color: string;
  category: TicketCategory;
  system: boolean;
  active: boolean;
  position: number;
  ticketCount: number;
}

export interface TicketFlow {
  reopenDays: number;
  firstTransition: { days: number; statusId: string | null };
  noResponse: { days: number; statusId: string | null };
  autoClose: { days: number; statusId: string | null; notifyRequester: boolean };
}

export const STATUSES_KEY = ['settings', 'ticket-statuses'] as const;
export const FLOW_KEY = ['settings', 'ticket-flow'] as const;
