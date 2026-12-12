'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  Building2,
  FileUp,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { FilterTabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { ImportDialog } from '@/features/imports/import-dialog';
import { ClientFormDialog } from './client-form-dialog';
import { RequestersSection } from './requesters-section';
import { CLIENTS_QUERY_KEY, formatCnpj, type ClientsPage as Page, type ClientView } from './types';

const t = messages.clients;
const PAGE_SIZE = 20;

function ClientDetail({
  client,
  canDelete,
  onEdit,
  onRemoved,
}: {
  client: ClientView;
  canDelete: boolean;
  onEdit: () => void;
  onRemoved: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const archived = client.archivedAt !== null;

  const run = async (action: () => Promise<unknown>, title: string, after?: () => void) => {
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
      toast({ title, tone: 'success' });
      after?.();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };

  const fields: Array<[string, string | null]> = [
    [t.name, client.name],
    [t.cnpj, formatCnpj(client.cnpj)],
    [t.address, client.address],
    [t.notes, client.notes],
    ...client.extraInfo.map((e): [string, string | null] => [e.key, e.value]),
  ];

  return (
    <Card aria-labelledby="client-detail-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-control bg-secondary-container text-on-secondary-container">
            <Building2 size={20} aria-hidden />
          </span>
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="client-detail-title" className="font-headline text-title-md text-on-surface">
                {client.name}
              </h2>
              {archived && <StatusBadge tone="neutral">{t.archivedBadge}</StatusBadge>}
            </div>
            <span className="text-body-sm text-on-surface-variant">
              CNPJ: {formatCnpj(client.cnpj)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {archived ? (
            <Button
              variant="secondary"
              icon={<ArchiveRestore size={16} aria-hidden />}
              onClick={() =>
                void run(() => apiDelete(`/v1/clients/${client.id}/archive`), t.unarchived)
              }
            >
              {t.unarchive}
            </Button>
          ) : (
            <ConfirmDialog
              trigger={
                <Button variant="secondary" icon={<Archive size={16} aria-hidden />}>
                  {t.archive}
                </Button>
              }
              title={t.archiveTitle}
              description={t.archiveDescription}
              confirmLabel={t.archive}
              tone="primary"
              onConfirm={() => run(() => apiPost(`/v1/clients/${client.id}/archive`), t.archived)}
            />
          )}
          <Button variant="secondary" icon={<Pencil size={16} aria-hidden />} onClick={onEdit}>
            {t.edit}
          </Button>
          {canDelete && (
            <ConfirmDialog
              trigger={
                <Button variant="danger" icon={<Trash2 size={16} aria-hidden />}>
                  {t.remove}
                </Button>
              }
              title={t.removeTitle}
              description={t.removeDescription}
              confirmLabel={messages.common.delete}
              onConfirm={() =>
                run(() => apiDelete(`/v1/clients/${client.id}`), t.removed, onRemoved)
              }
            />
          )}
        </div>
      </header>
      {archived && (
        <p className="rounded-control bg-surface-low px-3 py-2 text-body-md text-on-surface-variant">
          {t.archivedNotice}
        </p>
      )}
      <dl className="grid gap-4 sm:grid-cols-2">
        {fields.map(([label, value], i) => (
          <div key={`${label}-${i}`} className="flex flex-col gap-1">
            <dt className="text-label-sm text-on-surface-variant uppercase">{label}</dt>
            <dd
              className={cn(
                'text-body-md whitespace-pre-line',
                value ? 'text-on-surface' : 'text-on-surface-variant',
              )}
            >
              {value || t.noValue}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** H06 + H07: carteira de clientes (lista + detalhe) e requisitantes do cliente. */
export function ClientsPage() {
  const me = useMe();
  const permissions = me.data?.permissions ?? [];
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClientView | null>(null);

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

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    archived: String(tab === 'archived'),
  });
  if (debounced) params.set('search', debounced);
  const query = useQuery({
    queryKey: [...CLIENTS_QUERY_KEY, 'list', params.toString()],
    queryFn: () => apiGet<Page>(`/v1/clients?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.items;
  const selected = items?.find((c) => c.id === selectedId) ?? items?.[0] ?? null;

  const [importOpen, setImportOpen] = useState(false);
  const openForm = (client: ClientView | null) => {
    setEditing(client);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<FileUp size={16} aria-hidden />}
              onClick={() => setImportOpen(true)}
            >
              {messages.imports.open}
            </Button>
            <Button icon={<Plus size={16} aria-hidden />} onClick={() => openForm(null)}>
              {t.new}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <Card className="gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-md">{t.listTitle}</h2>
            {query.data && (
              <span className="text-body-sm text-on-surface-variant">
                {t.count(query.data.total)}
              </span>
            )}
          </header>
          <FilterTabs
            label={t.tabs}
            value={tab}
            onChange={(v) => {
              setTab(v);
              setPage(1);
              setSelectedId(null);
            }}
            options={[
              { value: 'active', label: t.tabActive, count: query.data?.totals.active },
              { value: 'archived', label: t.tabArchived, count: query.data?.totals.archived },
            ]}
          />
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
          {query.isError ? (
            <ErrorState description={query.error.message} onRetry={() => void query.refetch()} />
          ) : !items ? (
            <LoadingState />
          ) : items.length === 0 ? (
            <EmptyState
              title={t.emptyTitle}
              description={tab === 'archived' ? t.emptyArchived : t.emptyDescription}
            />
          ) : (
            <ul aria-label={t.listTitle} className="flex flex-col gap-1">
              {items.map((client) => {
                const current = client.id === selected?.id;
                return (
                  <li key={client.id}>
                    <button
                      type="button"
                      aria-current={current ? 'true' : undefined}
                      onClick={() => setSelectedId(client.id)}
                      className={cn(
                        'flex w-full flex-col gap-0.5 rounded-control px-3 py-2 text-left transition-colors',
                        current
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'hover:bg-surface-low',
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{client.name}</span>
                        <span className="text-body-sm text-on-surface-variant">
                          {t.requesterShort(client.requesterCount)}
                        </span>
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {formatCnpj(client.cnpj)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {query.data && query.data.total > PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={query.data.total}
              onPageChange={setPage}
            />
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          {selected ? (
            <>
              <ClientDetail
                client={selected}
                canDelete={permissions.includes('clients:delete')}
                onEdit={() => openForm(selected)}
                onRemoved={() => setSelectedId(null)}
              />
              <RequestersSection
                key={selected.id}
                client={selected}
                canDelete={permissions.includes('requesters:delete')}
                canAnonymize={permissions.includes('privacy:anonymize')}
              />
            </>
          ) : (
            items && (
              <Card>
                <EmptyState title={t.selectTitle} description={t.selectDescription} />
              </Card>
            )
          )}
        </div>
      </div>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <ClientFormDialog
        client={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={(c) => setSelectedId(c.id)}
      />
    </>
  );
}
