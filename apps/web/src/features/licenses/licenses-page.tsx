'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Link2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/features/assets/types';
import { useClientOptions } from '@/features/tickets/ticket-options';
import { ApiError, apiDelete, apiGet, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { AssignAssetsDialog } from './assign-dialogs';
import { LicenseSituationBadge } from './license-badges';
import { LicenseFormDialog } from './license-form-dialog';
import { LICENSES_QUERY_KEY, type LicensesPage, type LicenseView } from './types';

const t = messages.licenses;
const PAGE_SIZE = 20;
type Tab = keyof typeof t.situationTabs;

/** H24: controle de licenças (a API filtra pelos clientes do usuário). */
export function LicensesPageView() {
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [clientId, setClientId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Map<string, LicenseView>>(new Map());
  const [editing, setEditing] = useState<LicenseView | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [assignFor, setAssignFor] = useState<LicenseView[] | null>(null);
  const clients = useClientOptions();
  const canDelete = me.data?.permissions.includes('inventory:delete') ?? false;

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
  if (tab !== 'all') params.set('situation', tab);
  if (debounced) params.set('search', debounced);
  if (clientId) params.set('clientId', clientId);
  const query = useQuery({
    queryKey: [...LICENSES_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<LicensesPage>(`/v1/licenses?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const toggle = (row: LicenseView) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });
  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      await queryClient.invalidateQueries({ queryKey: LICENSES_QUERY_KEY });
      toast({ title: done, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };
  const openAssign = (rows: LicenseView[]) => {
    if (new Set(rows.map((r) => r.client.id)).size > 1) {
      toast({ title: t.mixedClients, tone: 'danger' });
      return;
    }
    setAssignFor(rows);
  };

  const columns: Column<LicenseView>[] = [
    {
      key: 'select',
      header: t.colSelect,
      cell: (r) => (
        <input
          type="checkbox"
          className="size-4 accent-primary"
          aria-label={t.select(r.name)}
          checked={selected.has(r.id)}
          onChange={() => toggle(r)}
        />
      ),
    },
    {
      key: 'software',
      header: t.colSoftware,
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{r.name}</span>
          <span className="font-mono text-mono-sm text-on-surface-variant">
            {r.serialKey ?? '—'}
          </span>
        </div>
      ),
    },
    { key: 'client', header: t.colClient, cell: (r) => r.client.name },
    {
      key: 'entry',
      header: t.colEntry,
      cell: (r) => <span className="tabular-nums">{formatDate(r.entryDate)}</span>,
    },
    {
      key: 'expiry',
      header: t.colExpiry,
      cell: (r) => <span className="tabular-nums">{formatDate(r.expiryDate)}</span>,
    },
    {
      key: 'quantity',
      header: t.colQuantity,
      cell: (r) => (
        <span className="whitespace-nowrap tabular-nums">{t.seats(r.available, r.quantity)}</span>
      ),
    },
    {
      key: 'status',
      header: t.colStatus,
      cell: (r) => <LicenseSituationBadge situation={r.situation} />,
    },
    {
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {!r.archivedAt && (
            <IconButton label={t.assignOne(r.name)} onClick={() => openAssign([r])}>
              <Link2 size={16} aria-hidden />
            </IconButton>
          )}
          <IconButton
            label={t.edit(r.name)}
            onClick={() => {
              setEditing(r);
              setFormOpen(true);
            }}
          >
            <Pencil size={16} aria-hidden />
          </IconButton>
          <IconButton
            label={`${r.archivedAt ? t.unarchive : t.archive} ${r.name}`}
            onClick={() =>
              void act(
                () => apiPost(`/v1/licenses/${r.id}/${r.archivedAt ? 'unarchive' : 'archive'}`),
                r.archivedAt ? t.unarchivedToast : t.archivedToast,
              )
            }
          >
            {r.archivedAt ? (
              <ArchiveRestore size={16} aria-hidden />
            ) : (
              <Archive size={16} aria-hidden />
            )}
          </IconButton>
          {canDelete && (
            <ConfirmDialog
              trigger={
                <IconButton label={t.remove(r.name)}>
                  <Trash2 size={16} aria-hidden />
                </IconButton>
              }
              title={t.removeTitle(r.name)}
              description={t.removeDescription}
              confirmLabel={messages.common.delete}
              tone="danger"
              onConfirm={() => act(() => apiDelete(`/v1/licenses/${r.id}`), t.removed)}
            />
          )}
        </div>
      ),
    },
  ];

  const totals = query.data?.totals;
  const kpis = [
    { label: t.kpiSeats, value: totals?.seats, className: 'text-on-surface' },
    { label: t.kpiAvailable, value: totals?.available, className: 'text-primary' },
    { label: t.kpiExpiring, value: totals?.expiringSoon, className: 'text-warning' },
  ];
  const assignClient = assignFor?.[0]?.client.id ?? '';

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            icon={<Plus size={16} aria-hidden />}
          >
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
      <FilterTabs
        label={t.situationLabel}
        value={tab}
        onChange={(value) => {
          setTab(value);
          setPage(1);
        }}
        options={(Object.keys(t.situationTabs) as Tab[]).map((value) => ({
          value,
          label: t.situationTabs[value],
          count: totals?.counts[value],
        }))}
      />
      <section className="grid gap-3 md:grid-cols-[2fr_1fr]">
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
          label={t.filterClient}
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: t.all }, ...(clients.data ?? [])]}
        />
      </section>
      {selected.size > 0 && (
        <div
          role="region"
          aria-label={t.selected(selected.size)}
          className="flex flex-wrap items-center gap-3 rounded-card bg-secondary-container px-4 py-2 text-on-secondary-container"
        >
          <span className="text-label-lg">{t.selected(selected.size)}</span>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Map())}>
            {t.clearSelection}
          </Button>
          <Button
            size="sm"
            className="ml-auto"
            onClick={() => openAssign([...selected.values()])}
            icon={<Link2 size={16} aria-hidden />}
          >
            {t.assignToAssets}
          </Button>
        </div>
      )}
      <DataTable
        caption={t.caption}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? query.error.message : null}
        onRetry={() => void query.refetch()}
        empty={{ title: t.emptyTitle, description: t.emptyDescription }}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
      <LicenseFormDialog
        key={editing?.id ?? 'new'}
        license={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
      <AssignAssetsDialog
        licenseIds={assignFor?.map((l) => l.id) ?? []}
        clientId={assignClient}
        open={assignFor !== null}
        onOpenChange={(o) => !o && setAssignFor(null)}
        onDone={() => setSelected(new Map())}
      />
    </>
  );
}
