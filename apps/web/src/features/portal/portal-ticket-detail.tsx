'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextAreaField } from '@/components/ui/field';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { TicketComposer } from '@/features/tickets/ticket-composer';
import { TicketTimeline } from '@/features/tickets/ticket-timeline';
import { formatDateTime, formatDuration } from '@/features/tickets/types';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { NewPortalTicketDialog } from './new-portal-ticket-dialog';
import { SituationBadge } from './situation-badge';
import { PORTAL_TICKETS_KEY, type PortalTicketDetail as Detail } from './types';

const t = messages.portal;
const tt = messages.tickets;

/** H10–H12: detalhe do chamado para o requisitante (sem notas internas). */
export function PortalTicketDetail({ id }: { id: string }) {
  const queryKey = [...PORTAL_TICKETS_KEY, 'detail', id];
  const query = useQuery({ queryKey, queryFn: () => apiGet<Detail>(`/v1/portal/tickets/${id}`) });
  if (query.isPending) return <LoadingState />;
  if (query.isError)
    return <ErrorState description={query.error.message} onRetry={() => void query.refetch()} />;
  return <Content ticket={query.data} queryKey={queryKey} />;
}

function Content({ ticket, queryKey }: { ticket: Detail; queryKey: readonly unknown[] }) {
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  const [creating, setCreating] = useState(false);
  const closed = ticket.status.category === 'CLOSED';

  const store = async (detail: Detail, message: string) => {
    queryClient.setQueryData(queryKey, detail);
    await queryClient.invalidateQueries({ queryKey: PORTAL_TICKETS_KEY, refetchType: 'none' });
    toast({ title: message, tone: 'success' });
  };

  return (
    <>
      <Link
        href="/portal"
        className="inline-flex items-center gap-1 self-start text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.back}
      </Link>
      <header className="flex flex-col gap-2">
        <span className="font-mono text-mono-sm text-on-surface-variant">{ticket.protocol}</span>
        <h1 className="font-headline text-headline-lg text-balance text-on-surface">
          {ticket.subject}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-body-md text-on-surface-variant">
          <SituationBadge category={ticket.status.category} />
          <span>
            {t.analystResponsible}: {ticket.assignee?.name ?? t.noAnalyst}
          </span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <CardHeader title={t.conversation} />
          <div className="rounded-card border border-outline-variant p-3">
            <p className="text-body-sm text-on-surface-variant">
              <strong className="font-medium text-on-surface">{t.you}</strong> ·{' '}
              {formatDateTime(ticket.createdAt)}
            </p>
            <p className="whitespace-pre-wrap text-body-md text-on-surface">{ticket.description}</p>
          </div>
          <TicketTimeline
            events={ticket.events}
            viewerId={me.data?.user.id}
            ownLabel={t.you}
            hideEmpty
          />
          <div className="border-t border-outline-variant pt-4">
            {!closed && (
              <TicketComposer
                label={t.replyLabel}
                submitLabel={t.sendReply}
                onSubmit={async (_kind, body) =>
                  store(
                    await apiPost<Detail>(`/v1/portal/tickets/${ticket.id}/replies`, { body }),
                    t.replied,
                  )
                }
              />
            )}
            {closed && ticket.canReopen && (
              <ReopenForm
                until={ticket.reopenUntil!}
                onReopen={async (reason) =>
                  store(
                    await apiPost<Detail>(`/v1/portal/tickets/${ticket.id}/reopen`, { reason }),
                    t.reopened,
                  )
                }
              />
            )}
            {closed && !ticket.canReopen && (
              <div className="flex flex-col items-start gap-3">
                <p className="text-body-md text-on-surface-variant">{t.reopenExpired}</p>
                <Button onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden />}>
                  {t.newTicket}
                </Button>
              </div>
            )}
          </div>
        </Card>

        <aside className="flex flex-col gap-4">
          <Card>
            <dl className="flex flex-col gap-3 text-body-sm">
              <div>
                <dt className="text-label-sm text-on-surface-variant uppercase">{tt.openedAt}</dt>
                <dd className="text-on-surface">{formatDateTime(ticket.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant uppercase">{tt.updatedAt}</dt>
                <dd className="text-on-surface">{formatDateTime(ticket.lastActivityAt)}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant uppercase">
                  {ticket.resolution.running ? tt.elapsedTime : tt.resolutionTime}
                </dt>
                <dd className="font-headline text-title-md tabular-nums text-on-surface">
                  {formatDuration(ticket.resolution.seconds)}
                </dd>
              </div>
            </dl>
          </Card>
          {!closed && (
            <ConfirmDialog
              trigger={
                <Button variant="secondary" icon={<CheckCircle2 size={16} aria-hidden />}>
                  {t.closeTicket}
                </Button>
              }
              title={t.closeTitle}
              description={t.closeDescription}
              confirmLabel={t.closeTicket}
              onConfirm={async () =>
                store(await apiPost<Detail>(`/v1/portal/tickets/${ticket.id}/close`), t.closed)
              }
            />
          )}
        </aside>
      </div>
      <NewPortalTicketDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(created) => router.push(`/portal/tickets/${created.id}`)}
      />
    </>
  );
}

function ReopenForm({
  until,
  onReopen,
}: {
  until: string;
  onReopen: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Informe o motivo da reabertura.');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await onReopen(reason.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.common.errorDescription);
      setSending(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <h2 className="font-headline text-title-md text-on-surface">{t.reopenTitle}</h2>
      <p className="text-body-sm text-on-surface-variant">{t.reopenHint(formatDateTime(until))}</p>
      <TextAreaField
        label={t.reopenReason}
        required
        rows={3}
        value={reason}
        error={error}
        onChange={(e) => setReason(e.target.value)}
      />
      <Button type="submit" loading={sending} className="self-end">
        {t.reopen}
      </Button>
    </form>
  );
}
