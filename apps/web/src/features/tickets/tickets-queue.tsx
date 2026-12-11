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
import { Pagination } from '@/components/ui/pagination';
import { apiGet } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { NewTicketDialog } from './new-ticket-dialog';
import { PriorityBadge, TicketStatusBadge } from './ticket-badges';
import {
  formatDateTime,
  formatDuration,
  PRIORITIES,
  TICKETS_QUERY_KEY,
  type TicketQueuePage,
  type TicketStatusView,
  type TicketView,
} from './types';

const t = messages.tickets;
const PAGE_SIZE = 20;

export function useTicketStatuses() {
  return useQuery({
    queryKey: ['ticket-statuses'],
    queryFn: () => apiGet<TicketStatusView[]>('/v1/ticket-statuses'),
    staleTime: 5 * 60_000,
  });
}

/** H14: fila do analista (só clientes associados; a API filtra). */
export function TicketsQueue() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [statusId, setStatusId] = useState('');
  const [priority, setPriority] = useState('');
  const [assigned, setAssigned] = useState('');
  const [sort, setSort] = useState<keyof typeof t.sort>('lastActivityAt');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const statuses = useTicketStatuses();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort });
  if (debounced) params.set('search', debounced);
  if (statusId) params.set('statusId', statusId);
  if (priority) params.set('priority', priority);
  if (assigned) params.set('assigned', assigned);
  const query = useQuery({
    queryKey: [...TICKETS_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<TicketQueuePage>(`/v1/tickets?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const filter = (set: (value: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setPage(1);
  };

  const columns: Column<TicketView>[] = [
    {
      key: 'protocol',
      header: t.colProtocol,
      cell: (r) => (
        // Link para teclado e leitores de tela; a linha inteira também abre.
        <Link
          href={`/tickets/${r.id}`}
          aria-label={t.open(r.protocol)}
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
            {t.colUpdated}: {formatDateTime(r.lastActivityAt)}
          </span>
        </div>
      ),
    },
    {
      key: 'client',
      header: t.colClient,
      cell: (r) => (
        <div className="flex flex-col">
          <span className="text-on-surface">{r.client.name}</span>
          <span className="text-body-sm text-on-surface-variant">{r.requester.name}</span>
        </div>
      ),
    },
    {
      key: 'priority',
      header: t.colPriority,
      cell: (r) => <PriorityBadge priority={r.priority} />,
    },
    { key: 'status', header: t.colStatus, cell: (r) => <TicketStatusBadge status={r.status} /> },
    { key: 'assignee', header: t.colAssignee, cell: (r) => r.assignee?.name ?? t.nobody },
    {
      key: 'time',
      header: t.colTime,
      cell: (r) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDuration(r.resolution.seconds)}
        </span>
      ),
    },
  ];

  const totals = query.data?.totals;
  const kpis = [
    { label: t.kpiQueue, value: totals?.queue, className: 'text-on-surface' },
    { label: t.kpiInProgress, value: totals?.inProgress, className: 'text-primary' },
    { label: t.kpiWaiting, value: totals?.waiting, className: 'text-info' },
  ];

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Button onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden />}>
            {t.new}
          </Button>
        }
      />

      <section aria-label={t.title} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-1">
            <span className="text-label-lg text-on-surface-variant">{kpi.label}</span>
            <span className={`font-headline text-headline-lg tabular-nums ${kpi.className}`}>
              {kpi.value ?? '–'}
            </span>
          </Card>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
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
          label={t.filterStatus}
          value={statusId}
          onChange={filter(setStatusId)}
          options={[
            { value: '', label: t.all },
            ...(statuses.data ?? []).map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <SelectField
          label={t.filterPriority}
          value={priority}
          onChange={filter(setPriority)}
          options={[
            { value: '', label: t.allPriorities },
            ...PRIORITIES.map((p) => ({ value: p, label: t.priority[p] })),
          ]}
        />
        <SelectField
          label={t.filterAssigned}
          value={assigned}
          onChange={filter(setAssigned)}
          options={[
            { value: '', label: t.all },
            { value: 'me', label: t.mine },
            { value: 'none', label: t.unassigned },
          ]}
        />
        <SelectField
          label={t.sortBy}
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as keyof typeof t.sort);
            setPage(1);
          }}
          options={(Object.keys(t.sort) as Array<keyof typeof t.sort>).map((key) => ({
            value: key,
            label: t.sort[key],
          }))}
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
        empty={{ title: t.emptyTitle, description: t.emptyDescription }}
        onRowClick={(r) => router.push(`/tickets/${r.id}`)}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}

      <NewTicketDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(ticket) => router.push(`/tickets/${ticket.id}`)}
      />
    </>
  );
}
