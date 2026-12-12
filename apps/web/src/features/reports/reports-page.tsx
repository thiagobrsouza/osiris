'use client';

import { useQuery } from '@tanstack/react-query';
import { Play, Sheet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/states';
import { formatDuration } from '@/features/tickets/types';
import { apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.reports;

export type ReportView = 'client' | 'period' | 'analyst';

interface ReportGroup {
  key: string;
  label: string;
  total: number;
  concluded: number;
  avgResolutionSeconds: number | null;
}

export interface TicketReport {
  totals: { total: number; concluded: number; avgResolutionSeconds: number | null };
  groups: ReportGroup[];
  topRequests: { subject: string; count: number }[];
}

interface ReportOptions {
  clients: { id: string; name: string }[];
  analysts: { id: string; name: string | null }[];
}

interface Filters {
  view: ReportView;
  clientId: string;
  assigneeId: string;
  from: string;
  to: string;
}

/** Data local do navegador em AAAA-MM-DD. */
function localIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Últimos 30 dias, incluindo hoje. */
export function defaultFilters(now = new Date()): Filters {
  const from = new Date(now);
  from.setDate(from.getDate() - 29);
  return { view: 'client', clientId: '', assigneeId: '', from: localIso(from), to: localIso(now) };
}

const brDate = (iso: string) => iso.split('-').reverse().join('/');

const duration = (seconds: number | null) => (seconds === null ? '—' : formatDuration(seconds));

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number | undefined;
  hint?: string;
}) {
  return (
    <div className="rounded-card border border-outline-variant bg-surface-lowest p-4 dark:bg-surface-low">
      <p className="text-label-lg text-on-surface-variant">{label}</p>
      <p className="mt-1 font-headline text-headline-lg text-on-surface tabular-nums">
        {value ?? '—'}
      </p>
      {hint && <p className="text-body-sm text-on-surface-variant">{hint}</p>}
    </div>
  );
}

function toParams(filters: Filters): string {
  const params = new URLSearchParams({ view: filters.view, from: filters.from, to: filters.to });
  if (filters.clientId) params.set('clientId', filters.clientId);
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
  return params.toString();
}

/** Configurações › Relatórios (H30): consolidação de chamados e "Gerar planilha" (XLSX). */
export function ReportsPage() {
  const me = useMe();
  const allowed = me.data?.permissions.includes('reports:read') ?? false;
  const [draft, setDraft] = useState<Filters>(() => defaultFilters());
  const [applied, setApplied] = useState<Filters>(draft);
  const invalidPeriod = Boolean(draft.from && draft.to && draft.to < draft.from);

  const options = useQuery({
    queryKey: ['reports', 'options'],
    queryFn: () => apiGet<ReportOptions>('/v1/reports/options'),
    enabled: allowed,
  });
  const params = toParams(applied);
  const report = useQuery({
    queryKey: ['reports', 'tickets', params],
    queryFn: () => apiGet<TicketReport>(`/v1/reports/tickets?${params}`),
    enabled: allowed,
  });

  if (me.data && !allowed) {
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  }

  const set = (key: keyof Filters) => (e: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [key]: e.target.value }));
  const run = (event: FormEvent) => {
    event.preventDefault();
    if (invalidPeriod || !draft.from || !draft.to) return;
    setApplied(draft);
    if (toParams(draft) === params) void report.refetch();
  };

  const columns: Column<ReportGroup>[] = [
    { key: 'label', header: t.colGroup[applied.view], cell: (g) => g.label },
    {
      key: 'total',
      header: t.colTotal,
      align: 'right',
      cell: (g) => <span className="tabular-nums">{g.total}</span>,
    },
    {
      key: 'concluded',
      header: t.colConcluded,
      align: 'right',
      cell: (g) => <span className="tabular-nums">{g.concluded}</span>,
    },
    {
      key: 'avg',
      header: t.colAvg,
      align: 'right',
      cell: (g) => <span className="tabular-nums">{duration(g.avgResolutionSeconds)}</span>,
    },
  ];
  const data = report.data;

  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>

      <Card>
        <form aria-label={t.filtersLabel} onSubmit={run} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-start">
            <SelectField
              label={t.view}
              value={draft.view}
              onChange={set('view')}
              options={(['client', 'period', 'analyst'] as const).map((v) => ({
                value: v,
                label: t.views[v],
              }))}
            />
            <SelectField
              label={t.client}
              placeholder={t.allClients}
              value={draft.clientId}
              onChange={set('clientId')}
              options={(options.data?.clients ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
            <SelectField
              label={t.analyst}
              placeholder={t.allAnalysts}
              value={draft.assigneeId}
              onChange={set('assigneeId')}
              options={(options.data?.analysts ?? []).map((a) => ({
                value: a.id,
                label: a.name ?? '—',
              }))}
            />
            <TextField
              label={t.from}
              type="date"
              value={draft.from}
              onChange={set('from')}
              required
            />
            <TextField
              label={t.to}
              type="date"
              value={draft.to}
              onChange={set('to')}
              required
              error={invalidPeriod ? t.invalidPeriod : undefined}
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-body-sm text-on-surface-variant">
              {t.showing(t.viewPhrase[applied.view], brDate(applied.from), brDate(applied.to))}
            </p>
            <div className="flex gap-2">
              <a
                href={`/api/v1/reports/tickets.xlsx?${params}`}
                download
                className={buttonClasses('secondary')}
              >
                <Sheet size={16} aria-hidden />
                {t.spreadsheet}
              </a>
              <Button type="submit" icon={<Play size={16} aria-hidden />} disabled={invalidPeriod}>
                {t.run}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <section aria-label={t.groupsCaption} className="grid gap-3 sm:grid-cols-3">
        <Kpi label={t.kpiTotal} value={data?.totals.total} />
        <Kpi label={t.kpiConcluded} value={data?.totals.concluded} />
        <Kpi
          label={t.kpiAvg}
          value={data ? duration(data.totals.avgResolutionSeconds) : undefined}
          hint={t.kpiAvgHint}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <DataTable
          caption={t.groupsCaption}
          columns={columns}
          rows={data?.groups}
          getRowKey={(g) => g.key || 'none'}
          loading={report.isPending && allowed}
          error={report.isError ? messages.common.errorDescription : null}
          onRetry={() => void report.refetch()}
          empty={{ title: t.emptyTitle, description: t.emptyDescription }}
        />
        <Card>
          <CardHeader title={t.topTitle} description={t.topDescription} />
          {data && data.topRequests.length > 0 ? (
            <ol className="flex flex-col gap-2">
              {data.topRequests.map((item, index) => (
                <li
                  key={item.subject}
                  className="flex items-baseline justify-between gap-3 border-b border-outline-variant pb-2 last:border-b-0"
                >
                  <span className="flex gap-2 text-body-md text-on-surface">
                    <span className="text-on-surface-variant tabular-nums">{index + 1}.</span>
                    {item.subject}
                  </span>
                  <span className="shrink-0 text-body-sm text-on-surface-variant tabular-nums">
                    {t.topCount(item.count)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body-sm text-on-surface-variant">{t.emptyDescription}</p>
          )}
        </Card>
      </div>
    </>
  );
}
