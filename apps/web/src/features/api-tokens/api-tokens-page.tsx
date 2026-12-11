'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { StatusBadge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiPost, apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { ApiTokenDialog } from './api-token-dialog';
import type { ApiTokenView } from './types';

const t = messages.apiTokens;
const KEY = ['api-tokens'] as const;
const TONES: Record<ApiTokenView['status'], BadgeTone> = {
  ACTIVE: 'success',
  EXPIRED: 'warning',
  REVOKED: 'neutral',
};
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
/** Expira no fim do dia: mostra o dia escolhido (o instante gravado é a meia-noite seguinte). */
const expiryDay = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(
    new Date(new Date(iso).getTime() - 1000),
  );

/** Configurações › Tokens de API (H21, só admin). */
export function ApiTokensPage() {
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const allowed = me.data?.permissions.includes('apiTokens:manage') ?? false;
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => apiGet<ApiTokenView[]>('/v1/api-tokens'),
    enabled: allowed,
  });
  if (me.data && !allowed) {
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  }

  const revoke = async (token: ApiTokenView) => {
    try {
      await apiPost(`/v1/api-tokens/${token.id}/revoke`);
      await queryClient.invalidateQueries({ queryKey: KEY });
      toast({ title: t.revoked, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };

  const columns: Column<ApiTokenView>[] = [
    {
      key: 'name',
      header: t.colName,
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-on-surface">{row.name}</span>
          <code className="font-mono text-mono-sm text-on-surface-variant">{row.prefix}…</code>
        </div>
      ),
    },
    {
      key: 'scopes',
      header: t.colScopes,
      cell: (row) => <span className="font-mono text-mono-sm">{row.scopes.join(', ')}</span>,
    },
    {
      key: 'clients',
      header: t.colClients,
      cell: (row) =>
        row.allClients ? (
          t.allClients
        ) : (
          <span title={row.clients.map((c) => c.name).join(', ')}>
            {row.clients.length <= 2
              ? row.clients.map((c) => c.name).join(', ')
              : t.clientsCount(row.clients.length)}
          </span>
        ),
    },
    {
      key: 'expires',
      header: t.colExpires,
      cell: (row) => (row.expiresAt ? expiryDay(row.expiresAt) : t.noExpiry),
    },
    {
      key: 'lastUsed',
      header: t.colLastUsed,
      cell: (row) => (row.lastUsedAt ? dateTime.format(new Date(row.lastUsedAt)) : t.never),
    },
    {
      key: 'status',
      header: t.colStatus,
      cell: (row) => <StatusBadge tone={TONES[row.status]}>{t.status[row.status]}</StatusBadge>,
    },
    {
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (row) =>
        row.status === 'REVOKED' ? null : (
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm" aria-label={`${t.revoke} ${row.name}`}>
                {t.revoke}
              </Button>
            }
            title={t.revokeTitle(row.name)}
            description={t.revokeDescription}
            confirmLabel={t.revoke}
            onConfirm={() => revoke(row)}
          />
        ),
    },
  ];

  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader
          title={t.title}
          description={t.description}
          actions={
            <Button icon={<Plus size={16} aria-hidden />} onClick={() => setOpen(true)}>
              {t.new}
            </Button>
          }
        />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>
      <DataTable
        caption={t.caption}
        columns={columns}
        rows={query.data}
        getRowKey={(row) => row.id}
        loading={query.isPending}
        error={query.isError ? messages.common.errorDescription : null}
        onRetry={() => void query.refetch()}
        empty={{
          title: t.emptyTitle,
          description: t.emptyDescription,
        }}
      />
      <ApiTokenDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={() => void queryClient.invalidateQueries({ queryKey: KEY })}
      />
    </>
  );
}
