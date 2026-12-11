'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState } from '@/components/ui/states';
import { apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.audit;
const PAGE_SIZE = 50;

interface AuditItem {
  id: string;
  createdAt: string;
  actorId: string | null;
  actorType: 'USER' | 'API_TOKEN' | 'SYSTEM';
  actorName: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  ip: string | null;
  summary: unknown;
}
interface AuditPage {
  items: AuditItem[];
  page: number;
  pageSize: number;
  total: number;
}
interface AuditOptions {
  actors: Array<{ id: string; name: string }>;
  actions: string[];
  entities: string[];
}
interface Filters {
  actorId: string;
  action: string;
  entity: string;
  from: string;
  to: string;
}
const EMPTY: Filters = { actorId: '', action: '', entity: '', from: '', to: '' };

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
});

/** Resumo guardado como texto ou objeto simples ({ motivo, tentativa... }). */
export function formatSummary(summary: unknown): string {
  if (summary === null || summary === undefined) return '';
  if (typeof summary === 'string') return summary;
  if (typeof summary === 'object' && !Array.isArray(summary)) {
    return Object.entries(summary as Record<string, unknown>)
      .map(
        ([key, value]) =>
          `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`,
      )
      .join(' · ');
  }
  return JSON.stringify(summary);
}

/** Período no fuso do navegador: "De" no início do dia, "Até" no fim. */
const startOfDay = (day: string) => new Date(`${day}T00:00:00`).toISOString();
const endOfDay = (day: string) => new Date(`${day}T23:59:59.999`).toISOString();

/** Configurações › Auditoria (H19, só admin). */
export function AuditPage() {
  const me = useMe();
  const allowed = me.data?.permissions.includes('audit:read') ?? false;
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const invalidPeriod = Boolean(filters.from && filters.to && filters.to < filters.from);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (filters.actorId) params.set('actorId', filters.actorId);
  if (filters.action) params.set('action', filters.action);
  if (filters.entity) params.set('entity', filters.entity);
  if (filters.from) params.set('from', startOfDay(filters.from));
  if (filters.to) params.set('to', endOfDay(filters.to));

  const options = useQuery({
    queryKey: ['audit', 'options'],
    queryFn: () => apiGet<AuditOptions>('/v1/audit/options'),
    enabled: allowed,
  });
  const query = useQuery({
    queryKey: ['audit', params.toString()],
    queryFn: () => apiGet<AuditPage>(`/v1/audit?${params.toString()}`),
    enabled: allowed && !invalidPeriod,
    placeholderData: keepPreviousData,
  });
  if (me.data && !allowed) {
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  }

  const set = (key: keyof Filters) => (e: { target: { value: string } }) => {
    setFilters((current) => ({ ...current, [key]: e.target.value }));
    setPage(1);
  };
  const columns: Column<AuditItem>[] = [
    {
      key: 'when',
      header: t.colWhen,
      cell: (row) => (
        <span className="tabular-nums whitespace-nowrap">
          {dateTime.format(new Date(row.createdAt))}
        </span>
      ),
    },
    {
      key: 'actor',
      header: t.colActor,
      cell: (row) =>
        row.actorType === 'SYSTEM' && !row.actorId ? (
          <span className="text-on-surface-variant">{t.system}</span>
        ) : (
          (row.actorName ?? <span className="text-on-surface-variant">{t.removedActor}</span>)
        ),
    },
    {
      key: 'action',
      header: t.colAction,
      cell: (row) => <code className="font-mono text-mono-sm">{row.action}</code>,
    },
    {
      key: 'entity',
      header: t.colEntity,
      cell: (row) =>
        row.entity ? (
          <span className="flex flex-col">
            <span>{row.entity}</span>
            {row.entityId && (
              <code className="font-mono text-mono-sm text-on-surface-variant" title={row.entityId}>
                {row.entityId.slice(0, 8)}…
              </code>
            )}
          </span>
        ) : null,
    },
    {
      key: 'ip',
      header: t.colIp,
      cell: (row) => <span className="font-mono text-mono-sm">{row.ip}</span>,
    },
    {
      key: 'summary',
      header: t.colSummary,
      className: 'max-w-md',
      cell: (row) => <span className="break-words">{formatSummary(row.summary)}</span>,
    },
  ];

  const hasFilters = Object.values(filters).some(Boolean);
  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>
      <form
        aria-label={t.filtersLabel}
        onSubmit={(e) => e.preventDefault()}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end"
      >
        <SelectField
          label={t.actor}
          placeholder={t.any}
          value={filters.actorId}
          onChange={set('actorId')}
          options={(options.data?.actors ?? []).map((a) => ({ value: a.id, label: a.name }))}
        />
        <SelectField
          label={t.action}
          placeholder={t.any}
          value={filters.action}
          onChange={set('action')}
          options={(options.data?.actions ?? []).map((a) => ({ value: a, label: a }))}
        />
        <SelectField
          label={t.entity}
          placeholder={t.any}
          value={filters.entity}
          onChange={set('entity')}
          options={(options.data?.entities ?? []).map((e) => ({ value: e, label: e }))}
        />
        <TextField label={t.from} type="date" value={filters.from} onChange={set('from')} />
        <TextField
          label={t.to}
          type="date"
          value={filters.to}
          onChange={set('to')}
          error={invalidPeriod ? t.invalidPeriod : undefined}
        />
        <Button
          variant="ghost"
          disabled={!hasFilters}
          onClick={() => {
            setFilters(EMPTY);
            setPage(1);
          }}
        >
          {t.clear}
        </Button>
      </form>
      <DataTable
        caption={t.caption}
        columns={columns}
        rows={invalidPeriod ? [] : query.data?.items}
        getRowKey={(row) => row.id}
        loading={!invalidPeriod && query.isPending}
        error={query.isError ? messages.common.errorDescription : null}
        onRetry={() => void query.refetch()}
        empty={{ title: t.emptyTitle, description: t.emptyDescription }}
      />
      {query.data && query.data.total > PAGE_SIZE && !invalidPeriod && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
    </>
  );
}
