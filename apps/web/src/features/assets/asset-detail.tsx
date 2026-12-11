'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ArrowLeft, KeyRound, Pencil, Trash2, Unlink } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/icon-button';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { AssignLicensesDialog } from '@/features/licenses/assign-dialogs';
import { LICENSES_QUERY_KEY } from '@/features/licenses/types';
import { ApiError, apiDelete, apiGet, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { AssetStatusBadge, SituationBadge } from './asset-badges';
import { AssetFormDialog } from './asset-form-dialog';
import { ASSETS_QUERY_KEY, formatDate, type AssetDetail as Detail } from './types';

const t = messages.assets;

/** H23: detalhe do ativo com licenças vinculadas. */
export function AssetDetail({ id }: { id: string }) {
  const me = useMe();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [linking, setLinking] = useState(false);
  const key = [...ASSETS_QUERY_KEY, 'detail', id];
  const query = useQuery({ queryKey: key, queryFn: () => apiGet<Detail>(`/v1/assets/${id}`) });
  const canDelete = me.data?.permissions.includes('inventory:delete') ?? false;

  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return notFound ? (
      <ErrorState title={messages.common.errorTitle} description={query.error.message} />
    ) : (
      <ErrorState onRetry={() => void query.refetch()} />
    );
  }
  const asset = query.data;
  const archived = asset.archivedAt !== null;

  const setArchived = async () => {
    try {
      const saved = await apiPost<Detail>(`/v1/assets/${id}/${archived ? 'unarchive' : 'archive'}`);
      queryClient.setQueryData(key, saved);
      await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
      toast({ title: archived ? t.unarchived : t.archived, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };
  const unassign = async (licenseId: string) => {
    try {
      await apiDelete(`/v1/licenses/${licenseId}/assets/${id}`);
      await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: LICENSES_QUERY_KEY });
      toast({ title: messages.licenses.unassigned, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };
  const remove = async () => {
    await apiDelete(`/v1/assets/${id}`);
    await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
    toast({ title: t.removed, tone: 'success' });
    router.push('/assets');
  };

  const info: Array<[string, string]> = [
    [t.fieldClient, asset.client.name],
    [t.fieldModel, `${asset.model.type} · ${asset.model.manufacturer} ${asset.model.name}`],
    [t.fieldOwner, asset.owner?.name ?? t.noOwner],
    [t.fieldSerial, asset.serial ?? '—'],
    [t.fieldEntry, formatDate(asset.entryDate)],
    [t.fieldExpiry, asset.expiryDate ? formatDate(asset.expiryDate) : t.noWarranty],
  ];

  return (
    <>
      <Link
        href="/assets"
        className="inline-flex items-center gap-1 self-start text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.backToList}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <span className="font-mono text-mono-sm text-on-surface-variant">{asset.code}</span>
          <h1 className="font-headline text-headline-lg text-on-surface">{asset.name}</h1>
          <div className="flex flex-wrap gap-2">
            <AssetStatusBadge status={asset.status} />
            <SituationBadge situation={asset.situation} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => setEditing(true)}
            icon={<Pencil size={16} aria-hidden />}
          >
            {t.edit}
          </Button>
          {archived ? (
            <Button
              variant="secondary"
              onClick={() => void setArchived()}
              icon={<ArchiveRestore size={16} aria-hidden />}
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
              onConfirm={setArchived}
            />
          )}
          {canDelete && (
            <ConfirmDialog
              trigger={
                <Button variant="danger" icon={<Trash2 size={16} aria-hidden />}>
                  {t.remove}
                </Button>
              }
              title={t.removeTitle}
              description={t.removeDescription}
              confirmLabel={t.remove}
              tone="danger"
              onConfirm={remove}
            />
          )}
        </div>
      </header>
      {archived && (
        <p className="rounded-card bg-surface-low p-3 text-body-md text-on-surface-variant">
          {t.archivedNotice}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader title={t.details} />
          <dl className="grid gap-3">
            {info.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-label-md text-on-surface-variant">{label}</dt>
                <dd className="text-body-md text-on-surface">{value}</dd>
              </div>
            ))}
            <div className="flex flex-col gap-0.5">
              <dt className="text-label-md text-on-surface-variant">{t.fieldNotes}</dt>
              <dd className="text-body-md whitespace-pre-wrap text-on-surface">
                {asset.notes ?? '—'}
              </dd>
            </div>
          </dl>
        </Card>
        <Card className="min-w-0 self-start">
          <CardHeader
            title={t.linkedLicenses}
            actions={
              !archived && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setLinking(true)}
                  icon={<KeyRound size={16} aria-hidden />}
                >
                  {t.linkLicense}
                </Button>
              )
            }
          />
          <DataTable
            caption={t.linkedLicenses}
            columns={[
              {
                key: 'name',
                header: t.colSoftware,
                cell: (l) => <span className="font-medium text-on-surface">{l.name}</span>,
              },
              {
                key: 'key',
                header: t.colKey,
                cell: (l) => <span className="font-mono text-mono-sm">{l.serialKey ?? '—'}</span>,
              },
              { key: 'expiry', header: t.colExpiry, cell: (l) => formatDate(l.expiryDate) },
              {
                key: 'actions',
                header: t.colActions,
                align: 'right',
                cell: (l) => (
                  <IconButton
                    label={messages.licenses.unassign(l.name)}
                    onClick={() => void unassign(l.id)}
                  >
                    <Unlink size={16} aria-hidden />
                  </IconButton>
                ),
              },
            ]}
            rows={asset.licenses}
            getRowKey={(l) => l.id}
            empty={{ title: t.linkedEmpty, description: t.linkedEmptyDescription }}
          />
        </Card>
      </div>
      <AssignLicensesDialog
        assetIds={[asset.id]}
        clientId={asset.client.id}
        open={linking}
        onOpenChange={setLinking}
      />
      <AssetFormDialog
        asset={asset}
        open={editing}
        onOpenChange={setEditing}
        onSaved={(saved) => queryClient.setQueryData(key, saved)}
      />
    </>
  );
}
