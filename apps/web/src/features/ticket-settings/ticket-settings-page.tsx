'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiDelete, apiGet, apiPatch } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { FlowForm } from './flow-form';
import { StatusDialog } from './status-dialog';
import { FLOW_KEY, STATUSES_KEY, type AdminTicketStatus, type TicketFlow } from './types';

const t = messages.ticketSettings;

/** Configurações › Definições de tickets (H18, admin e gerente). */
export function TicketSettingsPage() {
  const me = useMe();
  if (me.data && !me.data.permissions.includes('settings:system')) {
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  }
  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>
      <Content />
    </>
  );
}

function Content() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminTicketStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const statuses = useQuery({
    queryKey: STATUSES_KEY,
    queryFn: () => apiGet<AdminTicketStatus[]>('/v1/settings/ticket-statuses'),
  });
  const flow = useQuery({
    queryKey: FLOW_KEY,
    queryFn: () => apiGet<TicketFlow>('/v1/settings/ticket-flow'),
  });

  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      await queryClient.invalidateQueries({ queryKey: STATUSES_KEY });
      await queryClient.invalidateQueries({ queryKey: ['ticket-statuses'] });
      toast({ title: done, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };
  const open = (status: AdminTicketStatus | null) => {
    setEditing(status);
    setDialogOpen(true);
  };

  const columns: Column<AdminTicketStatus>[] = [
    {
      key: 'name',
      header: t.colName,
      cell: (s) => (
        <span className="inline-flex items-center gap-2 font-medium text-on-surface">
          <span
            className="size-3 rounded-pill border border-outline-variant"
            style={{ background: s.color }}
            aria-hidden
          />
          {s.name}
          {s.system && (
            <span className="text-body-sm font-normal text-on-surface-variant">({t.fixed})</span>
          )}
        </span>
      ),
    },
    { key: 'category', header: t.colCategory, cell: (s) => t.category[s.category] },
    { key: 'tickets', header: t.colTickets, align: 'right', cell: (s) => s.ticketCount },
    {
      key: 'situation',
      header: t.colSituation,
      cell: (s) => (
        <StatusBadge tone={s.active ? 'success' : 'neutral'}>
          {s.active ? t.active : t.inactive}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (s) => (
        <div className="flex justify-end gap-1">
          <IconButton label={t.edit(s.name)} onClick={() => open(s)}>
            <Pencil size={16} aria-hidden />
          </IconButton>
          {!s.system && (
            <IconButton
              label={s.active ? t.deactivate(s.name) : t.activate(s.name)}
              onClick={() =>
                void act(
                  () => apiPatch(`/v1/settings/ticket-statuses/${s.id}`, { active: !s.active }),
                  t.toggled,
                )
              }
            >
              {s.active ? <PowerOff size={16} aria-hidden /> : <Power size={16} aria-hidden />}
            </IconButton>
          )}
          {!s.system && s.ticketCount === 0 && (
            <ConfirmDialog
              trigger={
                <IconButton label={t.remove(s.name)}>
                  <Trash2 size={16} aria-hidden />
                </IconButton>
              }
              title={t.removeTitle(s.name)}
              description={t.removeDescription}
              confirmLabel={messages.common.delete}
              tone="danger"
              onConfirm={() =>
                act(() => apiDelete(`/v1/settings/ticket-statuses/${s.id}`), t.removed)
              }
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {flow.isError || statuses.isError ? (
        <ErrorState onRetry={() => void Promise.all([flow.refetch(), statuses.refetch()])} />
      ) : flow.data && statuses.data ? (
        <FlowForm flow={flow.data} statuses={statuses.data} />
      ) : (
        <LoadingState />
      )}
      <Card className="self-start">
        <CardHeader
          title={t.statusesTitle}
          description={t.statusesDescription}
          actions={
            <Button size="sm" onClick={() => open(null)} icon={<Plus size={16} aria-hidden />}>
              {t.newStatus}
            </Button>
          }
        />
        <DataTable
          caption={t.caption}
          columns={columns}
          rows={statuses.data}
          getRowKey={(s) => s.id}
          loading={statuses.isPending}
          error={statuses.isError ? statuses.error.message : null}
          onRetry={() => void statuses.refetch()}
          empty={{ title: messages.common.emptyTitle, description: t.statusesDescription }}
        />
      </Card>
      <StatusDialog status={editing} open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
