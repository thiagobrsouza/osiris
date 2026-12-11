'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookMarked, KeyRound, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { Button, buttonClasses } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import type { CatalogItem } from '@/features/catalog/types';
import { AssignLicensesDialog } from '@/features/licenses/assign-dialogs';
import { useClientOptions } from '@/features/tickets/ticket-options';
import { apiGet } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { AssetStatusBadge, SituationBadge } from './asset-badges';
import { AssetFormDialog } from './asset-form-dialog';
import {
  ASSET_STATUSES,
  ASSETS_QUERY_KEY,
  formatDate,
  type AssetsPage,
  type AssetView,
} from './types';

const t = messages.assets;
const PAGE_SIZE = 20;
type Tab = keyof typeof t.situationTabs;

function useCatalogList(kind: 'types' | 'manufacturers') {
  return useQuery({
    queryKey: ['catalog', kind],
    queryFn: () => apiGet<CatalogItem[]>(`/v1/catalog/${kind}`),
  });
}

/** H23: inventário de ativos (a API filtra pelos clientes do usuário). */
export function AssetsPageView() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [clientId, setClientId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [manufacturerId, setManufacturerId] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Map<string, AssetView>>(new Map());
  const [linking, setLinking] = useState(false);
  const toast = useToast();
  const clients = useClientOptions();
  const types = useCatalogList('types');
  const makers = useCatalogList('manufacturers');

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
  if (tab !== 'active') params.set('situation', tab);
  if (debounced) params.set('search', debounced);
  if (status) params.set('status', status);
  if (clientId) params.set('clientId', clientId);
  if (typeId) params.set('typeId', typeId);
  if (manufacturerId) params.set('manufacturerId', manufacturerId);
  const query = useQuery({
    queryKey: [...ASSETS_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<AssetsPage>(`/v1/assets?${params.toString()}`),
    placeholderData: keepPreviousData,
  });
  const filter = (set: (value: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setPage(1);
  };
  const all = { value: '', label: t.all };

  const toggle = (row: AssetView) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });
  const chosen = [...selected.values()];
  const openLink = () => {
    if (new Set(chosen.map((a) => a.client.id)).size > 1) {
      toast({ title: t.mixedClients, tone: 'danger' });
      return;
    }
    setLinking(true);
  };

  const columns: Column<AssetView>[] = [
    {
      key: 'select',
      header: t.colSelect,
      cell: (r) => (
        <input
          type="checkbox"
          className="size-4 accent-primary"
          aria-label={t.selectAsset(r.code)}
          checked={selected.has(r.id)}
          disabled={r.archivedAt !== null}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggle(r)}
        />
      ),
    },
    {
      key: 'code',
      header: t.colCode,
      cell: (r) => (
        <Link
          href={`/assets/${r.id}`}
          aria-label={t.open(r.code)}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-mono-sm whitespace-nowrap text-primary hover:underline"
        >
          {r.code}
        </Link>
      ),
    },
    {
      key: 'asset',
      header: t.colAsset,
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{r.name}</span>
          <span className="text-body-sm text-on-surface-variant">
            {r.model.type} · {r.model.manufacturer} {r.model.name}
          </span>
        </div>
      ),
    },
    { key: 'client', header: t.colClient, cell: (r) => r.client.name },
    { key: 'licenses', header: t.colLicenses, cell: (r) => t.licenses(r.licenseCount) },
    {
      key: 'warranty',
      header: t.colWarranty,
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap tabular-nums">
            {r.expiryDate ? formatDate(r.expiryDate) : t.noWarranty}
          </span>
          {r.situation !== 'valid' && <SituationBadge situation={r.situation} />}
        </div>
      ),
    },
    { key: 'status', header: t.colStatus, cell: (r) => <AssetStatusBadge status={r.status} /> },
  ];

  const totals = query.data?.totals;
  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <>
            <Link href="/assets/catalog" className={buttonClasses('secondary')}>
              <BookMarked size={16} aria-hidden />
              {t.catalog}
            </Link>
            <Button onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden />}>
              {t.new}
            </Button>
          </>
        }
      />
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
          count: totals?.[value],
        }))}
      />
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
          value={status}
          onChange={filter(setStatus)}
          options={[all, ...ASSET_STATUSES.map((s) => ({ value: s, label: t.status[s] }))]}
        />
        <SelectField
          label={t.filterClient}
          value={clientId}
          onChange={filter(setClientId)}
          options={[all, ...(clients.data ?? [])]}
        />
        <SelectField
          label={t.filterType}
          value={typeId}
          onChange={filter(setTypeId)}
          options={[all, ...(types.data ?? []).map((x) => ({ value: x.id, label: x.name }))]}
        />
        <SelectField
          label={t.filterManufacturer}
          value={manufacturerId}
          onChange={filter(setManufacturerId)}
          options={[all, ...(makers.data ?? []).map((x) => ({ value: x.id, label: x.name }))]}
        />
      </section>
      {query.data && (
        <p className="text-body-sm text-on-surface-variant">{t.count(query.data.total)}</p>
      )}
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
            onClick={openLink}
            icon={<KeyRound size={16} aria-hidden />}
          >
            {t.linkLicenses}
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
        onRowClick={(r) => router.push(`/assets/${r.id}`)}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
      <AssignLicensesDialog
        assetIds={chosen.map((a) => a.id)}
        clientId={chosen[0]?.client.id ?? ''}
        open={linking}
        onOpenChange={setLinking}
        onDone={() => setSelected(new Map())}
      />
      <AssetFormDialog
        asset={null}
        open={creating}
        onOpenChange={setCreating}
        onSaved={(asset) => router.push(`/assets/${asset.id}`)}
      />
    </>
  );
}
