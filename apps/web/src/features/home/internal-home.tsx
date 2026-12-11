'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Laptop, Plus, RefreshCcw, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { BADGE_DOTS } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { formatDate } from '@/features/assets/types';
import { ChangeStatusBadge } from '@/features/changes/change-badges';
import { formatWindow, type ChangeView } from '@/features/changes/types';
import { NewTicketDialog } from '@/features/tickets/new-ticket-dialog';
import { TicketStatusBadge } from '@/features/tickets/ticket-badges';
import { CATEGORY_TONE, formatDateTime, type TicketCategory } from '@/features/tickets/types';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';

const t = messages.home;

export interface DashboardData {
  periodDays: number;
  tickets: {
    active: number;
    open: number;
    byStatus: Array<{
      id: string;
      name: string;
      color: string;
      category: TicketCategory;
      count: number;
    }>;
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
  changes: { upcoming: ChangeView[]; pending: number; week: number; weekAwaiting: number };
  recentTickets: Array<{
    id: string;
    protocol: string;
    subject: string;
    client: string;
    assignee: string | null;
    updatedAt: string;
    status: { name: string; color: string; category: TicketCategory };
  }>;
}

export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;
const number = new Intl.NumberFormat('pt-BR');
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });

function Kpi({
  title,
  hint,
  value,
  detail,
  icon,
}: {
  title: string;
  hint: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-headline text-title-md text-on-surface">{title}</h2>
          <p className="text-body-sm text-on-surface-variant">{hint}</p>
        </div>
        <span
          className="rounded-control bg-secondary-container p-2 text-on-secondary-container"
          aria-hidden
        >
          {icon}
        </span>
      </div>
      <p className="mt-4 font-headline text-display-lg text-on-surface tabular-nums">{value}</p>
      <p className="text-body-sm text-on-surface-variant">{detail}</p>
    </Card>
  );
}

/** Barras por status (cada uma com nome, quantidade e percentual: cor nunca sozinha). */
function StatusBars({ data }: { data: DashboardData }) {
  const { byStatus, periodTotal } = data.tickets;
  const max = Math.max(1, ...byStatus.map((s) => s.count));
  return (
    <Card>
      <CardHeader
        title={t.byStatusTitle}
        description={t.byStatusDescription(periodTotal, data.periodDays)}
        actions={
          <span className="text-label-lg text-on-surface-variant tabular-nums">
            {t.total(periodTotal)}
          </span>
        }
      />
      {byStatus.length === 0 ? (
        <p className="text-body-md text-on-surface-variant">{t.byStatusEmpty}</p>
      ) : (
        <ul aria-label={t.byStatusTitle} className="flex flex-col gap-3">
          {byStatus.map((s) => {
            const share = percent.format(s.count / periodTotal);
            return (
              <li
                key={s.id}
                title={`${s.name}: ${s.count} (${share})`}
                className="grid grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-3"
              >
                <span className="truncate text-body-md text-on-surface">{s.name}</span>
                <span className="h-3 rounded-sm bg-surface-container">
                  <span
                    className={cn('block h-full rounded-sm', BADGE_DOTS[CATEGORY_TONE[s.category]])}
                    style={{ width: `${Math.max(2, (s.count / max) * 100)}%` }}
                  />
                </span>
                <span className="text-body-md text-on-surface tabular-nums">
                  {s.count} <span className="text-on-surface-variant">· {share}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function ExpiringLicenses({ data }: { data: DashboardData }) {
  return (
    <Card>
      <CardHeader
        title={t.expiringTitle}
        actions={
          <Link href="/licenses" className={buttonClasses('ghost', 'sm')}>
            {t.seeLicenses}
          </Link>
        }
      />
      {data.expiringLicenses.length === 0 ? (
        <p className="text-body-md text-on-surface-variant">{t.expiringEmpty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-variant">
          {data.expiringLicenses.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-body-md font-medium text-on-surface">{l.name}</p>
                <p className="truncate text-body-sm text-on-surface-variant">
                  {l.client} · {t.seats(l.used, l.quantity)}
                </p>
              </div>
              <span
                title={formatDate(l.expiryDate)}
                className={cn(
                  'shrink-0 rounded-pill px-2 py-0.5 text-label-md tabular-nums',
                  l.daysLeft <= 7
                    ? 'bg-danger-container text-on-danger-container'
                    : 'bg-warning-container text-on-warning-container',
                )}
              >
                {t.daysLeft(l.daysLeft)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** H27: próximas GMUDs (não encerradas, janela ainda por vir ou em andamento). */
function UpcomingChanges({ data }: { data: DashboardData }) {
  const { upcoming, pending } = data.changes;
  return (
    <Card>
      <CardHeader
        title={t.changesTitle}
        actions={
          pending > 0 ? (
            <span className="text-label-lg text-on-surface-variant tabular-nums">
              {t.changesPending(pending)}
            </span>
          ) : undefined
        }
      />
      {upcoming.length === 0 ? (
        <p className="text-body-md text-on-surface-variant">{t.changesEmpty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-variant">
          {upcoming.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <Link
                  href={`/changes/${c.id}`}
                  className="block truncate text-body-md font-medium text-on-surface hover:underline"
                >
                  {c.title}
                </Link>
                <p className="truncate text-body-sm text-on-surface-variant">
                  {c.code} · {formatWindow(c.startsAt, c.endsAt)}
                </p>
              </div>
              <ChangeStatusBadge status={c.status} />
            </li>
          ))}
        </ul>
      )}
      <Link href="/changes" className={cn(buttonClasses('secondary', 'sm'), 'mt-3 w-full')}>
        {t.seeChanges}
      </Link>
    </Card>
  );
}

type Recent = DashboardData['recentTickets'][number];

/** Tela inicial interna (H14/H25, design `dashboard_inicial_os_ris`). */
export function InternalHome() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const query = useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: () => apiGet<DashboardData>('/v1/dashboard'),
  });
  const data = query.data;

  const columns: Column<Recent>[] = [
    {
      key: 'code',
      header: t.colCode,
      cell: (r) => <span className="font-mono text-body-sm">{r.protocol}</span>,
    },
    {
      key: 'subject',
      header: t.colSubject,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-on-surface">{r.subject}</p>
          <p className="truncate text-body-sm text-on-surface-variant">{r.client}</p>
        </div>
      ),
    },
    {
      key: 'assignee',
      header: t.colAssignee,
      cell: (r) => r.assignee ?? <span className="text-on-surface-variant">{t.unassigned}</span>,
    },
    { key: 'updated', header: t.colUpdated, cell: (r) => formatDateTime(r.updatedAt) },
    { key: 'status', header: t.colStatus, cell: (r) => <TicketStatusBadge status={r.status} /> },
  ];

  return (
    <>
      <PageHeader
        title={t.dashboardTitle}
        description={t.dashboardDescription}
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={() => setCreating(true)}>
            {t.newTicket}
          </Button>
        }
      />
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <>
          <p className="flex w-fit items-center gap-2 rounded-control border border-outline-variant px-3 py-1.5 text-label-lg text-on-surface-variant">
            <CalendarDays size={16} aria-hidden />
            {t.period(data.periodDays)}
          </p>
          <section className="grid gap-4 md:grid-cols-3">
            <Kpi
              title={t.kpiTickets}
              hint={t.kpiTicketsHint}
              value={number.format(data.tickets.active)}
              detail={t.kpiTicketsDetail(data.tickets.open)}
              icon={<Ticket size={20} />}
            />
            <Kpi
              title={t.kpiInventory}
              hint={t.kpiInventoryHint}
              value={number.format(data.inventory.assets)}
              detail={t.kpiInventoryDetail(data.inventory.licensesExpiring)}
              icon={<Laptop size={20} />}
            />
            <Kpi
              title={t.kpiChanges}
              hint={t.kpiChangesHint}
              value={number.format(data.changes.week)}
              detail={t.kpiChangesDetail(data.changes.weekAwaiting)}
              icon={<RefreshCcw size={20} />}
            />
          </section>
          <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
            <StatusBars data={data} />
            <div className="flex flex-col gap-4">
              <ExpiringLicenses data={data} />
              <UpcomingChanges data={data} />
            </div>
          </div>
          <Card>
            <CardHeader
              title={t.recentTitle}
              description={t.recentDescription}
              actions={
                <Link href="/tickets" className={buttonClasses('ghost', 'sm')}>
                  {t.seeAll}
                </Link>
              }
            />
            <DataTable
              caption={t.recentTitle}
              columns={columns}
              rows={data.recentTickets}
              getRowKey={(r) => r.id}
              empty={{ title: t.recentEmpty, description: t.recentEmptyHint }}
              onRowClick={(r) => router.push(`/tickets/${r.id}`)}
            />
          </Card>
        </>
      )}
      <NewTicketDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(ticket) => router.push(`/tickets/${ticket.id}`)}
      />
    </>
  );
}
