import type { BadgeTone } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TicketCategory = 'OPEN' | 'IN_PROGRESS' | 'WAITING_REQUESTER' | 'RESOLVED' | 'CLOSED';

export interface TicketStatusView {
  id: string;
  name: string;
  color: string;
  category: TicketCategory;
  active?: boolean;
}

export interface PersonRef {
  id: string;
  name: string;
}

export interface TicketView {
  id: string;
  number: number;
  protocol: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  version: number;
  status: TicketStatusView;
  client: PersonRef;
  requester: PersonRef;
  assignee: PersonRef | null;
  asset: { id: string; label: string } | null;
  createdAt: string;
  lastActivityAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  resolution: { seconds: number; running: boolean };
}

export interface TicketChange {
  field: keyof typeof messages.tickets.change;
  from: string | null;
  to: string | null;
}

export interface TicketEvent {
  id: string;
  type: 'REPLY' | 'NOTE' | 'CHANGE' | 'SYSTEM' | 'REMINDER';
  channel: 'WEB' | 'EMAIL' | 'API' | 'SYSTEM';
  body: string | null;
  changes: TicketChange[] | null;
  createdAt: string;
  author: { id: string; name: string; role: string } | null;
}

export interface TicketDetail extends TicketView {
  events: TicketEvent[];
}

export interface TicketQueuePage {
  items: TicketView[];
  page: number;
  pageSize: number;
  total: number;
  totals: { queue: number; inProgress: number; waiting: number };
}

export const TICKETS_QUERY_KEY = ['tickets'] as const;
export const PRIORITIES: readonly TicketPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const PRIORITY_TONE: Record<TicketPriority, BadgeTone> = {
  CRITICAL: 'danger',
  HIGH: 'warning',
  MEDIUM: 'info',
  LOW: 'neutral',
};

export const CATEGORY_TONE: Record<TicketCategory, BadgeTone> = {
  OPEN: 'info',
  IN_PROGRESS: 'primary',
  WAITING_REQUESTER: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};

/** H16: "2 d 4 h 15 min". */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'menos de 1 min';
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** "09/12/2026 às 11:10". */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso)).replace(', ', ' às ');
}
