'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { FilterTabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiDelete, apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { CatalogItemDialog } from './catalog-item-dialog';
import { catalogKey, type CatalogItem, type CatalogModel, type CatalogTab } from './types';

const t = messages.catalog;
type Row = CatalogItem | CatalogModel;

/** H22: catálogo de tipos, fabricantes e modelos (acessível por Ativos). */
export function CatalogPage() {
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<CatalogTab>('types');
  const [editing, setEditing] = useState<Row | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inUse, setInUse] = useState<{ message: string; usedBy: string[] } | null>(null);
  const canDelete = me.data?.permissions.includes('inventory:delete') ?? false;

  const types = useQuery({
    queryKey: catalogKey('types'),
    queryFn: () => apiGet<CatalogItem[]>('/v1/catalog/types'),
  });
  const manufacturers = useQuery({
    queryKey: catalogKey('manufacturers'),
    queryFn: () => apiGet<CatalogItem[]>('/v1/catalog/manufacturers'),
  });
  const models = useQuery({
    queryKey: catalogKey('models'),
    queryFn: () => apiGet<CatalogModel[]>('/v1/catalog/models'),
  });
  const current = { types, manufacturers, models }[tab];

  const open = (row: Row | null) => {
    setEditing(row);
    setDialogOpen(true);
  };
  const remove = async (row: Row) => {
    try {
      await apiDelete(`/v1/catalog/${tab}/${row.id}`);
      await queryClient.invalidateQueries({ queryKey: ['catalog'] });
      toast({ title: t.removed, tone: 'success' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CATALOG_IN_USE') {
        setInUse({ message: err.message, usedBy: err.usedBy });
      } else {
        toast({
          title: err instanceof ApiError ? err.message : messages.common.errorDescription,
          tone: 'danger',
        });
      }
    }
  };

  const nameCol: Column<Row> = {
    key: 'name',
    header: t.colName,
    cell: (r) => <span className="font-medium text-on-surface">{r.name}</span>,
  };
  const notesCol: Column<Row> = {
    key: 'notes',
    header: t.colNotes,
    cell: (r) => <span className="text-on-surface-variant">{r.notes ?? '—'}</span>,
  };
  const actionsCol: Column<Row> = {
    key: 'actions',
    header: t.colActions,
    align: 'right',
    cell: (r) => (
      <div className="flex justify-end gap-1">
        <IconButton label={t.edit(r.name)} onClick={() => open(r)}>
          <Pencil size={16} aria-hidden />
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
            onConfirm={() => remove(r)}
          />
        )}
      </div>
    ),
  };
  const columns: Column<Row>[] =
    tab === 'models'
      ? [
          nameCol,
          {
            key: 'manufacturer',
            header: t.colManufacturer,
            cell: (r) => (r as CatalogModel).manufacturer.name,
          },
          { key: 'type', header: t.colType, cell: (r) => (r as CatalogModel).type.name },
          {
            key: 'usage',
            header: t.colUsage,
            cell: (r) => t.usage((r as CatalogModel).assetCount, (r as CatalogModel).licenseCount),
          },
          actionsCol,
        ]
      : [
          nameCol,
          notesCol,
          {
            key: 'models',
            header: t.colModels,
            align: 'right',
            cell: (r) => (r as CatalogItem).modelCount,
          },
          actionsCol,
        ];

  const noBase = tab === 'models' && (types.data?.length === 0 || manufacturers.data?.length === 0);

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Link href="/assets" className={buttonClasses('secondary')}>
            <ArrowLeft size={16} aria-hidden />
            {t.backToAssets}
          </Link>
        }
      />
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            label={t.tabsLabel}
            value={tab}
            onChange={setTab}
            options={(['types', 'manufacturers', 'models'] as const).map((value) => ({
              value,
              label: t.tabs[value],
              count: { types, manufacturers, models }[value].data?.length,
            }))}
          />
          <Button
            size="sm"
            onClick={() => open(null)}
            disabled={noBase}
            icon={<Plus size={16} aria-hidden />}
          >
            {t.newItem[tab]}
          </Button>
        </div>
        {noBase && <p className="mb-3 text-body-sm text-on-surface-variant">{t.needBoth}</p>}
        <DataTable
          caption={t.caption[tab]}
          columns={columns}
          rows={current.data as Row[] | undefined}
          getRowKey={(r) => r.id}
          loading={current.isPending}
          error={current.isError ? current.error.message : null}
          onRetry={() => void current.refetch()}
          empty={{ title: t.emptyTitle[tab], description: t.emptyDescription[tab] }}
        />
      </Card>
      <CatalogItemDialog
        key={`${tab}-${editing?.id ?? 'new'}`}
        tab={tab}
        item={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        types={types.data ?? []}
        manufacturers={manufacturers.data ?? []}
      />
      <FormDialog
        open={inUse !== null}
        onOpenChange={(o) => !o && setInUse(null)}
        title={t.inUseTitle}
      >
        <div className="flex flex-col gap-3">
          <p className="text-body-md text-on-surface">{inUse?.message}</p>
          {inUse && inUse.usedBy.length > 0 && (
            <>
              <p className="text-label-lg text-on-surface-variant">{t.inUseList}</p>
              <ul className="list-disc pl-5 text-body-md text-on-surface">
                {inUse.usedBy.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
          <Button className="self-end" onClick={() => setInUse(null)}>
            {messages.common.close}
          </Button>
        </div>
      </FormDialog>
    </>
  );
}
