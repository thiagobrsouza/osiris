'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, TextField } from '@/components/ui/field';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { PriorityBadge, TicketStatusBadge } from './ticket-badges';
import { TicketComposer } from './ticket-composer';
import {
  useAssetOptions,
  useAssigneeOptions,
  useClientOptions,
  useRequesterOptions,
} from './ticket-options';
import { TicketTimeline } from './ticket-timeline';
import { useTicketStatuses } from './tickets-queue';
import {
  formatDateTime,
  formatDuration,
  PRIORITIES,
  TICKETS_QUERY_KEY,
  type TicketDetail as Detail,
  type TicketPriority,
} from './types';

const t = messages.tickets;

interface FormInput {
  subject: string;
  statusId: string;
  priority: TicketPriority;
  clientId: string;
  requesterId: string;
  assigneeId: string;
  assetId: string;
}

function toForm(ticket: Detail): FormInput {
  return {
    subject: ticket.subject,
    statusId: ticket.status.id,
    priority: ticket.priority,
    clientId: ticket.client.id,
    requesterId: ticket.requester.id,
    assigneeId: ticket.assignee?.id ?? '',
    assetId: ticket.asset?.id ?? '',
  };
}

/** H14–H16: detalhe do chamado para o analista. */
export function TicketDetailPage({ id }: { id: string }) {
  const queryKey = [...TICKETS_QUERY_KEY, 'detail', id];
  const query = useQuery({ queryKey, queryFn: () => apiGet<Detail>(`/v1/tickets/${id}`) });
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState description={query.error.message} onRetry={() => void query.refetch()} />;
  }
  return <TicketDetailContent ticket={query.data} queryKey={queryKey} />;
}

function TicketDetailContent({
  ticket,
  queryKey,
}: {
  ticket: Detail;
  queryKey: readonly unknown[];
}) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const me = useMe();
  const canDelete = me.data?.permissions.includes('tickets:delete') ?? false;
  const [error, setError] = useState<string | null>(null);
  const statuses = useTicketStatuses();
  const form = useForm<FormInput>({ values: toForm(ticket) });
  const clientId = useWatch({ control: form.control, name: 'clientId' });
  const clients = useClientOptions();
  const requesters = useRequesterOptions(clientId);
  const assignees = useAssigneeOptions(clientId);
  const assets = useAssetOptions(clientId);

  const store = (detail: Detail) => {
    queryClient.setQueryData(queryKey, detail);
    void queryClient.invalidateQueries({
      queryKey: TICKETS_QUERY_KEY,
      exact: false,
      refetchType: 'none',
    });
  };

  const save = form.handleSubmit(async (values) => {
    setError(null);
    const initial = toForm(ticket);
    const changed = Object.fromEntries(
      (Object.keys(values) as Array<keyof FormInput>)
        .filter((key) => values[key] !== initial[key])
        .map((key) => [
          key,
          key === 'assigneeId' || key === 'assetId' ? values[key] || null : values[key],
        ]),
    );
    try {
      store(
        await apiPatch<Detail>(`/v1/tickets/${ticket.id}`, { version: ticket.version, ...changed }),
      );
      toast({ title: t.saved, tone: 'success' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERSION_CONFLICT') {
        setError(t.conflict);
        await queryClient.invalidateQueries({ queryKey });
        return;
      }
      setError(
        applyApiError(err, form.setError, [
          'subject',
          'statusId',
          'requesterId',
          'assigneeId',
          'assetId',
        ]),
      );
    }
  });

  const addEvent = async (type: 'REPLY' | 'NOTE', body: string) => {
    store(await apiPost<Detail>(`/v1/tickets/${ticket.id}/events`, { type, body }));
    toast({ title: type === 'REPLY' ? t.replySent : t.noteSaved, tone: 'success' });
  };

  const remove = async () => {
    await apiDelete(`/v1/tickets/${ticket.id}`);
    await queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    toast({ title: t.deleted, tone: 'success' });
    router.push('/tickets');
  };

  const errors = form.formState.errors;
  return (
    <>
      <Link
        href="/tickets"
        className="inline-flex items-center gap-1 self-start text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.backToQueue}
      </Link>
      <header className="flex flex-col gap-2">
        <span className="font-mono text-mono-sm text-on-surface-variant">{ticket.protocol}</span>
        <h1 className="font-headline text-headline-lg text-balance text-on-surface">
          {ticket.subject}
        </h1>
        <p className="text-body-md text-on-surface-variant">
          {ticket.client.name} · {t.fieldRequester}: {ticket.requester.name}
        </p>
        <div className="flex flex-wrap gap-2">
          <TicketStatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={t.fieldDescription} />
            <p className="whitespace-pre-wrap text-body-md text-on-surface">{ticket.description}</p>
          </Card>
          <Card>
            <CardHeader title={t.history} />
            <TicketTimeline events={ticket.events} />
            <div className="border-t border-outline-variant pt-4">
              <TicketComposer allowNote onSubmit={addEvent} />
            </div>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t.details} />
            <dl className="grid grid-cols-2 gap-3 text-body-sm">
              <div>
                <dt className="text-label-sm text-on-surface-variant uppercase">{t.openedAt}</dt>
                <dd className="text-on-surface">{formatDateTime(ticket.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant uppercase">{t.updatedAt}</dt>
                <dd className="text-on-surface">{formatDateTime(ticket.lastActivityAt)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-label-sm text-on-surface-variant uppercase">
                  {ticket.resolution.running ? t.elapsedTime : t.resolutionTime}
                </dt>
                <dd className="font-headline text-title-md tabular-nums text-on-surface">
                  {formatDuration(ticket.resolution.seconds)}
                </dd>
              </div>
            </dl>
            <form
              onSubmit={save}
              noValidate
              className="flex flex-col gap-4 border-t border-outline-variant pt-4"
            >
              <FormError message={error} />
              <TextField
                label={t.fieldSubject}
                error={errors.subject?.message}
                {...form.register('subject', { required: 'Informe o assunto.' })}
              />
              <SelectField
                label={t.fieldStatus}
                options={(statuses.data ?? [ticket.status])
                  .filter((s) => s.active !== false || s.id === ticket.status.id)
                  .map((s) => ({ value: s.id, label: s.name }))}
                error={errors.statusId?.message}
                {...form.register('statusId')}
              />
              <SelectField
                label={t.fieldPriority}
                options={PRIORITIES.map((p) => ({ value: p, label: t.priority[p] }))}
                {...form.register('priority')}
              />
              <SelectField
                label={t.fieldAssignee}
                placeholder={t.nobody}
                options={
                  assignees.data ??
                  (ticket.assignee
                    ? [{ value: ticket.assignee.id, label: ticket.assignee.name }]
                    : [])
                }
                error={errors.assigneeId?.message}
                {...form.register('assigneeId')}
              />
              <SelectField
                label={t.fieldClient}
                options={clients.data ?? [{ value: ticket.client.id, label: ticket.client.name }]}
                {...form.register('clientId', {
                  onChange: () => {
                    form.setValue('requesterId', '');
                    form.setValue('assigneeId', '');
                    form.setValue('assetId', '');
                  },
                })}
              />
              <SelectField
                label={t.fieldRequester}
                placeholder={t.chooseRequester}
                options={
                  requesters.data ?? [{ value: ticket.requester.id, label: ticket.requester.name }]
                }
                error={errors.requesterId?.message}
                {...form.register('requesterId')}
              />
              <SelectField
                label={t.fieldAsset}
                placeholder={t.noAsset}
                options={
                  assets.data ??
                  (ticket.asset ? [{ value: ticket.asset.id, label: ticket.asset.label }] : [])
                }
                error={errors.assetId?.message}
                {...form.register('assetId')}
              />
              <Button
                type="submit"
                loading={form.formState.isSubmitting}
                disabled={!form.formState.isDirty}
              >
                {t.saveChanges}
              </Button>
            </form>
          </Card>
          {canDelete && (
            <ConfirmDialog
              trigger={
                <Button
                  variant="danger"
                  icon={<Trash2 size={16} aria-hidden />}
                  className="self-start"
                >
                  {t.deleteTicket}
                </Button>
              }
              title={t.deleteTitle(ticket.protocol)}
              description={t.deleteDescription}
              confirmLabel={messages.common.delete}
              onConfirm={remove}
            />
          )}
        </aside>
      </div>
    </>
  );
}
