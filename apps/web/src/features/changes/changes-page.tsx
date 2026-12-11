'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { useClientOptions } from '@/features/tickets/ticket-options';
import { apiGet } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { ChangeStatusBadge, RiskBadge } from './change-badges';
import { ChangeFormDialog } from './change-form-dialog';
import {
  CHANGE_RISKS,
  CHANGE_STATUSES,
  CHANGES_QUERY_KEY,
  formatWindow,
  type ChangesPage,
  type ChangeView,
} from './types';

const t = messages.changes;
const PAGE_SIZE = 20;

function Kpi({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-card border border-outline-variant bg-surface-lowest p-4 dark:bg-surface-low">
      <p className="text-label-lg text-on-surface-variant">{label}</p>
      <p className="mt-1 font-headline text-headline-lg text-on-surface tabular-nums">
        {value ?? '—'}
      </p>
    </div>
  );
}

function approvalText(c: ChangeView): string {
  if (!c.approvalRequired || !c.approver) return t.noApproval;
  return c.approver.name;
}

/** H27: lista de GMUDs com totais e filtros (a API filtra pelos clientes do usuário). */
export function ChangesPageView() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [risk, setRisk] = useState('');
  const [status, setStatus] = useState('');
  const [clientId, setClientId] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const clients = useClientOptions();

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
  if (risk) params.set('risk', risk);
  if (status) params.set('status', status);
  if (clientId) params.set('clientId', clientId);
  const query = useQuery({
    queryKey: [...CHANGES_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<ChangesPage>(`/v1/changes?${params.toString()}`),
    placeholderData: keepPreviousData,
  });
  const filter = (set: (value: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setPage(1);
  };
  const all = { value: '', label: t.all };

  const columns: Column<ChangeView>[] = [
    {
      key: 'code',
      header: t.colCode,
      cell: (r) => (
        <Link
          href={`/changes/${r.id}`}
          aria-label={t.open(r.code)}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-mono-sm whitespace-nowrap text-primary hover:underline"
        >
          {r.code}
        </Link>
      ),
    },
    {
      key: 'change',
      header: t.colChange,
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{r.title}</span>
          <span className="text-body-sm text-on-surface-variant">{r.client.name}</span>
        </div>
      ),
    },
    { key: 'owner', header: t.colOwner, cell: (r) => r.owner.name },
    {
      key: 'window',
      header: t.colWindow,
      cell: (r) => <span className="tabular-nums">{formatWindow(r.startsAt, r.endsAt)}</span>,
    },
    { key: 'risk', header: t.colRisk, cell: (r) => <RiskBadge risk={r.risk} /> },
    { key: 'approval', header: t.colApproval, cell: approvalText },
    { key: 'status', header: t.colStatus, cell: (r) => <ChangeStatusBadge status={r.status} /> },
  ];

  const totals = query.data?.totals;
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
      <section aria-label={t.caption} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t.kpiScheduled} value={totals?.scheduled} />
        <Kpi label={t.kpiAwaiting} value={totals?.awaitingApproval} />
        <Kpi label={t.kpiReady} value={totals?.ready} />
        <Kpi label={t.kpiHighRisk} value={totals?.highRisk} />
      </section>
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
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
          label={t.filterRisk}
          value={risk}
          onChange={filter(setRisk)}
          options={[
            all,
            ...[...CHANGE_RISKS].reverse().map((r) => ({ value: r, label: t.risk[r] })),
          ]}
        />
        <SelectField
          label={t.filterStatus}
          value={status}
          onChange={filter(setStatus)}
          options={[all, ...CHANGE_STATUSES.map((s) => ({ value: s, label: t.status[s] }))]}
        />
        <SelectField
          label={t.filterClient}
          value={clientId}
          onChange={filter(setClientId)}
          options={[all, ...(clients.data ?? [])]}
        />
      </section>
      {query.data && (
        <p className="text-body-sm text-on-surface-variant">{t.count(query.data.total)}</p>
      )}
      <DataTable
        caption={t.caption}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? messages.common.errorDescription : null}
        onRetry={() => void query.refetch()}
        empty={{ title: t.emptyTitle, description: t.emptyDescription }}
        onRowClick={(r) => router.push(`/changes/${r.id}`)}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
      <ChangeFormDialog
        change={null}
        open={creating}
        onOpenChange={setCreating}
        onSaved={(saved) => router.push(`/changes/${saved.id}`)}
      />
    </>
  );
}
