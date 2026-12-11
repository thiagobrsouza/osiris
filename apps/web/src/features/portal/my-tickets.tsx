'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { PendingApprovals } from '@/features/changes/change-approval';
import { Pagination } from '@/components/ui/pagination';
import { formatDateTime, type TicketCategory, type TicketView } from '@/features/tickets/types';
import { apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { NewPortalTicketDialog } from './new-portal-ticket-dialog';
import { SituationBadge } from './situation-badge';
import { PORTAL_TICKETS_KEY, type PortalTicketPage } from './types';

const t = messages.portal;
const PAGE_SIZE = 20;
const CATEGORIES: readonly TicketCategory[] = [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_REQUESTER',
  'RESOLVED',
  'CLOSED',
];

/** H10: só os chamados que o requisitante abriu (a API garante). */
export function MyTickets() {
  const router = useRouter();
  const me = useMe();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  // Só volta à página 1 quando a busca muda de fato (não ao abrir a tela).
  useEffect(() => {
    const next = search.trim();
    if (next === debounced) return;
    const timer = setTimeout(() => {
      setDebounced(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debounced]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (debounced) params.set('search', debounced);
  if (category) params.set('category', category);
  const query = useQuery({
    queryKey: [...PORTAL_TICKETS_KEY, params.toString()],
    queryFn: () => apiGet<PortalTicketPage>(`/v1/portal/tickets?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const columns: Column<TicketView>[] = [
    {
      key: 'protocol',
      header: t.colProtocol,
      cell: (r) => (
        <Link
          href={`/portal/tickets/${r.id}`}
          aria-label={t.follow(r.protocol)}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-mono-sm whitespace-nowrap text-primary hover:underline"
        >
          {r.protocol}
        </Link>
      ),
    },
    {
      key: 'subject',
      header: t.colSubject,
      cell: (r) => (
        <div className="flex max-w-80 flex-col">
          <span className="font-medium text-on-surface">{r.subject}</span>
          <span className="text-body-sm text-on-surface-variant">
            {r.assignee ? t.analyst(r.assignee.name) : t.noAnalyst}
          </span>
        </div>
      ),
    },
    { key: 'opened', header: t.colOpened, cell: (r) => formatDateTime(r.createdAt) },
    { key: 'updated', header: t.colUpdated, cell: (r) => formatDateTime(r.lastActivityAt) },
    {
      key: 'situation',
      header: t.colSituation,
      cell: (r) => <SituationBadge category={r.status.category} />,
    },
  ];

  const totals = query.data?.totals;
  const kpis = [
    { label: t.kpiActive, value: totals?.active, className: 'text-on-surface' },
    { label: t.kpiWaiting, value: totals?.waiting, className: 'text-warning' },
    { label: t.kpiResolved, value: totals?.resolved, className: 'text-success' },
  ];
  const filtered = Boolean(debounced || category);

  return (
    <>
      <PageHeader
        title={t.welcome(me.data?.user.name ?? '')}
        description={t.intro}
        actions={
          <Button onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden />}>
            {t.newTicket}
          </Button>
        }
      />
      <PendingApprovals />
      <section aria-label={t.myTickets} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-1">
            <span className="text-label-lg text-on-surface-variant">{kpi.label}</span>
            <span className={`font-headline text-headline-lg tabular-nums ${kpi.className}`}>
              {kpi.value ?? '–'}
            </span>
          </Card>
        ))}
      </section>
      <section className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute bottom-3 left-3 text-on-surface-variant"
            aria-hidden
          />
          <TextField
            label={t.search}
            type="search"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <SelectField
          label={t.filterSituation}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: t.all },
            ...CATEGORIES.map((c) => ({ value: c, label: t.situation[c] })),
          ]}
        />
      </section>
      <DataTable
        caption={t.caption}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? query.error.message : null}
        onRetry={() => void query.refetch()}
        empty={{
          title: filtered ? t.emptyFiltered : t.emptyTitle,
          description: t.emptyDescription,
        }}
        onRowClick={(r) => router.push(`/portal/tickets/${r.id}`)}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
      <NewPortalTicketDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(ticket) => router.push(`/portal/tickets/${ticket.id}`)}
      />
    </>
  );
}
