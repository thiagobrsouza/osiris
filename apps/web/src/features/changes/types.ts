import type { BadgeTone } from '@/components/ui/badge';

export const CHANGE_RISKS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export const CHANGE_STATUSES = [
  'PLANNED',
  'AWAITING_APPROVAL',
  'APPROVED',
  'EXECUTED',
  'CANCELED',
] as const;
export type ChangeRisk = (typeof CHANGE_RISKS)[number];
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export interface ChangeView {
  id: string;
  code: string;
  title: string;
  client: { id: string; name: string };
  owner: { id: string; name: string };
  approver: { id: string; name: string } | null;
  risk: ChangeRisk;
  status: ChangeStatus;
  approvalRequired: boolean;
  startsAt: string;
  endsAt: string;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  ticketCount: number;
}

export interface ChangeDetail extends ChangeView {
  description: string;
  tickets: Array<{
    id: string;
    protocol: string;
    subject: string;
    status: {
      name: string;
      category: 'OPEN' | 'IN_PROGRESS' | 'WAITING_REQUESTER' | 'RESOLVED' | 'CLOSED';
    };
  }>;
  events: Array<{
    id: string;
    action: string;
    body: string | null;
    author: string | null;
    createdAt: string;
  }>;
  can: {
    edit: boolean;
    requestApproval: boolean;
    registerApproval: boolean;
    execute: boolean;
    cancel: boolean;
  };
}

export interface ChangesPage {
  items: ChangeView[];
  page: number;
  pageSize: number;
  total: number;
  totals: { scheduled: number; awaitingApproval: number; ready: number; highRisk: number };
}

export const CHANGES_QUERY_KEY = ['changes'] as const;

export const RISK_TONE: Record<ChangeRisk, BadgeTone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
};

export const STATUS_TONE: Record<ChangeStatus, BadgeTone> = {
  PLANNED: 'info',
  AWAITING_APPROVAL: 'warning',
  APPROVED: 'primary',
  EXECUTED: 'success',
  CANCELED: 'neutral',
};

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** "09/01/2027, 22:00 às 23:30" (com as duas datas se a janela vira o dia). */
export function formatWindow(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return day.format(start) === day.format(end)
    ? `${dateTime.format(start)} às ${time.format(end)}`
    : `${dateTime.format(start)} até ${dateTime.format(end)}`;
}

/** ISO → valor de <input type="datetime-local"> no fuso do navegador. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Valor de datetime-local → ISO (o navegador interpreta no fuso local). */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}
