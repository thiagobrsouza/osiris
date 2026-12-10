'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Mail, Pencil, RotateCcw, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/icon-button';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { RequesterFormDialog } from './requester-form-dialog';
import {
  CLIENTS_QUERY_KEY,
  type ClientView,
  type RequestersPage,
  type RequesterView,
} from './types';

const t = messages.clients;
const p = messages.privacy;
const status = messages.users.status;
const PAGE_SIZE = 20;

const TONE = {
  PENDING: 'warning',
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  ANONYMIZED: 'neutral',
} as const;

/** O servidor já grava "Titular anonimizado #id" no nome (ADR-017). */
export function displayName(r: RequesterView): string {
  return r.status === 'ANONYMIZED' && !r.name.startsWith('Titular')
    ? t.anonymizedName(r.id)
    : r.name;
}

/** H07: requisitantes do cliente selecionado. */
export function RequestersSection({
  client,
  canDelete,
  canAnonymize = false,
}: {
  client: ClientView;
  canDelete: boolean;
  canAnonymize?: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [group, setGroup] = useState<'current' | 'inactive'>('current');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<RequesterView | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const query = useQuery({
    queryKey: [...CLIENTS_QUERY_KEY, client.id, 'requesters', group, page],
    queryFn: () =>
      apiGet<RequestersPage>(
        `/v1/clients/${client.id}/requesters?group=${group}&page=${page}&pageSize=${PAGE_SIZE}`,
      ),
    placeholderData: keepPreviousData,
  });

  const act = async (run: () => Promise<unknown>, title: string) => {
    try {
      await run();
      await queryClient.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
      toast({ title, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };

  const open = (r: RequesterView | null) => {
    setEditing(r);
    setDialogOpen(true);
  };

  const columns: Column<RequesterView>[] = [
    {
      key: 'name',
      header: t.colName,
      cell: (r) => <span className="font-medium">{displayName(r)}</span>,
    },
    { key: 'email', header: t.colEmail, cell: (r) => r.email ?? '–' },
    { key: 'phone', header: t.colPhone, cell: (r) => r.phone ?? '–' },
    {
      key: 'status',
      header: t.colStatus,
      cell: (r) => <StatusBadge tone={TONE[r.status]}>{status[r.status]}</StatusBadge>,
    },
    {
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (r) =>
        r.status === 'ANONYMIZED' ? null : (
          <div className="flex justify-end gap-1">
            {r.status === 'PENDING' && (
              <Button
                variant="ghost"
                icon={<Mail size={16} aria-hidden />}
                aria-label={`${t.resend}: ${r.name}`}
                onClick={() => void act(() => apiPost(`/v1/users/${r.id}/invite`), t.inviteSent)}
              >
                {t.resendShort}
              </Button>
            )}
            <IconButton label={t.editRequester(r.name)} onClick={() => open(r)}>
              <Pencil size={16} aria-hidden />
            </IconButton>
            {r.status === 'ACTIVE' && (
              <ConfirmDialog
                trigger={
                  <IconButton label={t.inactivate(r.name)}>
                    <UserMinus size={16} aria-hidden />
                  </IconButton>
                }
                title={t.inactivateTitle}
                description={t.inactivateDescription}
                confirmLabel={t.inactivateConfirm}
                onConfirm={() =>
                  act(
                    () => apiPatch(`/v1/requesters/${r.id}`, { status: 'INACTIVE' }),
                    t.inactivated,
                  )
                }
              />
            )}
            {r.status === 'INACTIVE' && (
              <IconButton
                label={t.reactivate(r.name)}
                onClick={() =>
                  void act(
                    () => apiPatch(`/v1/requesters/${r.id}`, { status: 'ACTIVE' }),
                    t.reactivated,
                  )
                }
              >
                <RotateCcw size={16} aria-hidden />
              </IconButton>
            )}
            {canAnonymize && (
              <ConfirmDialog
                trigger={
                  <IconButton label={p.action(r.name)}>
                    <EyeOff size={16} aria-hidden />
                  </IconButton>
                }
                title={p.title}
                description={p.description}
                confirmLabel={p.confirm}
                confirmationText={p.confirmWord}
                onConfirm={() => act(() => apiPost(`/v1/users/${r.id}/anonymize`), p.done)}
              />
            )}
            {canDelete && (
              <ConfirmDialog
                trigger={
                  <IconButton label={t.removeRequester(r.name)}>
                    <Trash2 size={16} aria-hidden />
                  </IconButton>
                }
                title={t.removeRequesterTitle}
                description={t.removeRequesterDescription}
                confirmLabel={messages.common.delete}
                onConfirm={() => act(() => apiDelete(`/v1/requesters/${r.id}`), t.requesterRemoved)}
              />
            )}
          </div>
        ),
    },
  ];

  const totals = query.data?.totals;

  return (
    <Card>
      <CardHeader
        title={t.requesters}
        actions={
          <Button icon={<UserPlus size={16} aria-hidden />} onClick={() => open(null)}>
            {t.addRequester}
          </Button>
        }
      />
      <FilterTabs
        label={t.requesterTabs}
        value={group}
        onChange={(v) => {
          setGroup(v);
          setPage(1);
        }}
        options={[
          { value: 'current', label: t.tabCurrent, count: totals?.current },
          { value: 'inactive', label: t.tabInactive, count: totals?.inactive },
        ]}
      />
      <DataTable
        caption={t.requestersCaption(client.name)}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? query.error.message : null}
        onRetry={() => void query.refetch()}
        empty={{ title: t.noRequesters, description: t.noRequestersDescription }}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}
      <RequesterFormDialog
        clientId={client.id}
        requester={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </Card>
  );
}
