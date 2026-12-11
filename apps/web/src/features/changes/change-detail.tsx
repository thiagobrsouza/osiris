'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CheckCheck,
  Link2,
  Pencil,
  PlayCircle,
  Send,
  Trash2,
  Unlink,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, TextAreaField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { PickList } from '@/features/licenses/assign-dialogs';
import { TicketStatusBadge } from '@/features/tickets/ticket-badges';
import { useRequesterOptions } from '@/features/tickets/ticket-options';
import { formatDateTime } from '@/features/tickets/types';
import { ApiError, apiDelete, apiGet, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { ChangeStatusBadge, RiskBadge } from './change-badges';
import { ChangeFormDialog } from './change-form-dialog';
import { CHANGES_QUERY_KEY, formatWindow, type ChangeDetail as Detail } from './types';

const t = messages.changes;

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : messages.common.errorDescription;
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-label-md text-on-surface-variant">{label}</dt>
      <dd className="text-body-md text-on-surface">{children}</dd>
    </div>
  );
}

function approvalSummary(c: Detail): string {
  if (!c.approvalRequired || !c.approver) return t.noApproval;
  if (c.status === 'AWAITING_APPROVAL') return t.approvalPending(c.approver.name);
  if (c.approvedAt) return t.approvalDone(c.approver.name);
  return t.approvalNeeded(c.approver.name);
}

/** Diálogo com observação opcional ("Registrar aprovação"). */
function NoteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirm,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirm: string;
  onSubmit: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(note.trim());
      setNote('');
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={error} />
        <TextAreaField
          label={t.note}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={busy}>
            {confirm}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}

function RequestApprovalDialog({
  change,
  open,
  onOpenChange,
  onDone,
}: {
  change: Detail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (saved: Detail) => void;
}) {
  const requesters = useRequesterOptions(open ? change.client.id : '');
  const [approverId, setApproverId] = useState(change.approver?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approverId) {
      setError('Escolha o requisitante que aprova.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDone(await apiPost<Detail>(`/v1/changes/${change.id}/request-approval`, { approverId }));
      onOpenChange(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.requestApprovalTitle}
      description={t.approverHint}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={error} />
        <SelectField
          label={t.fieldApprover}
          value={approverId}
          onChange={(e) => setApproverId(e.target.value)}
          options={[{ value: '', label: t.noApprover }, ...(requesters.data ?? [])]}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={busy} icon={<Send size={16} aria-hidden />}>
            {t.requestApprovalSend}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}

function LinkTicketsDialog({
  change,
  open,
  onOpenChange,
  onDone,
}: {
  change: Detail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (saved: Detail) => void;
}) {
  const tickets = useQuery({
    queryKey: ['tickets', 'change-link', change.client.id],
    queryFn: () =>
      apiGet<{ items: Array<{ id: string; protocol: string; subject: string }> }>(
        `/v1/tickets?clientId=${change.client.id}&pageSize=100`,
      ),
    enabled: open,
  });
  const linked = new Set(change.tickets.map((x) => x.id));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const close = (next: boolean) => {
    if (!next) setSelected(new Set());
    onOpenChange(next);
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(
        await apiPost<Detail>(`/v1/changes/${change.id}/tickets`, { ticketIds: [...selected] }),
      );
      close(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      title={t.linkTicketsTitle}
      description={change.client.name}
    >
      <FormError message={error} />
      <PickList
        items={tickets.data?.items
          .filter((x) => !linked.has(x.id))
          .map((x) => ({ id: x.id, label: `${x.protocol} ${x.subject}` }))}
        selected={selected}
        onToggle={toggle}
        searchLabel={t.linkTicketsSearch}
        empty={t.linkTicketsNone}
      />
      <footer className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => close(false)}>
          {messages.common.cancel}
        </Button>
        <Button disabled={selected.size === 0} loading={busy} onClick={() => void submit()}>
          {t.linkTicketsSave(selected.size)}
        </Button>
      </footer>
    </FormDialog>
  );
}

/** H27: detalhe da GMUD com ações, chamados relacionados e histórico. */
export function ChangeDetail({ id }: { id: string }) {
  const me = useMe();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'edit' | 'request' | 'approve' | 'tickets' | null>(null);
  const key = [...CHANGES_QUERY_KEY, 'detail', id];
  const query = useQuery({ queryKey: key, queryFn: () => apiGet<Detail>(`/v1/changes/${id}`) });
  const canDelete = me.data?.permissions.includes('changes:delete') ?? false;

  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return notFound ? (
      <ErrorState title={messages.common.errorTitle} description={query.error.message} />
    ) : (
      <ErrorState onRetry={() => void query.refetch()} />
    );
  }
  const change = query.data;

  const saved = async (next: Detail, title?: string) => {
    queryClient.setQueryData(key, next);
    await queryClient.invalidateQueries({
      queryKey: CHANGES_QUERY_KEY,
      exact: false,
      refetchType: 'none',
    });
    if (title) toast({ title, tone: 'success' });
  };
  const act = async (path: string, title: string, body: object = {}) => {
    try {
      await saved(await apiPost<Detail>(`/v1/changes/${id}/${path}`, body), title);
    } catch (err) {
      toast({ title: errorText(err), tone: 'danger' });
    }
  };
  const unlink = async (ticketId: string) => {
    try {
      await saved(
        await apiDelete<Detail>(`/v1/changes/${id}/tickets/${ticketId}`),
        t.ticketUnlinked,
      );
    } catch (err) {
      toast({ title: errorText(err), tone: 'danger' });
    }
  };
  const remove = async () => {
    try {
      await apiDelete(`/v1/changes/${id}`);
      await queryClient.invalidateQueries({ queryKey: CHANGES_QUERY_KEY });
      toast({ title: t.deleted, tone: 'success' });
      router.push('/changes');
    } catch (err) {
      toast({ title: errorText(err), tone: 'danger' });
    }
  };

  return (
    <>
      <Link
        href="/changes"
        className="flex w-fit items-center gap-1 text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.back}
      </Link>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-mono-sm text-on-surface-variant">{change.code}</span>
          <ChangeStatusBadge status={change.status} />
          <RiskBadge risk={change.risk} />
        </div>
        <h1 className="font-headline text-headline-lg text-balance text-on-surface">
          {change.title}
        </h1>
        <p className="text-body-md text-on-surface-variant">{change.client.name}</p>
        <div className="flex flex-wrap gap-2">
          {change.can.registerApproval && (
            <Button
              variant="secondary"
              onClick={() => setDialog('approve')}
              icon={<CheckCheck size={16} aria-hidden />}
            >
              {t.registerApproval}
            </Button>
          )}
          {change.can.execute && (
            <ConfirmDialog
              trigger={<Button icon={<PlayCircle size={16} aria-hidden />}>{t.execute}</Button>}
              title={t.executeTitle}
              description={t.executeDescription}
              confirmLabel={t.execute}
              tone="primary"
              onConfirm={() => act('execute', t.executed)}
            />
          )}
          {change.can.requestApproval && (
            <Button
              variant="secondary"
              onClick={() => setDialog('request')}
              icon={<Send size={16} aria-hidden />}
            >
              {t.requestApproval}
            </Button>
          )}
          {change.can.edit && (
            <Button
              variant="secondary"
              onClick={() => setDialog('edit')}
              icon={<Pencil size={16} aria-hidden />}
            >
              {t.edit}
            </Button>
          )}
          {change.can.cancel && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" icon={<Ban size={16} aria-hidden />}>
                  {t.cancel}
                </Button>
              }
              title={t.cancelTitle}
              description={t.cancelDescription}
              confirmLabel={t.cancel}
              onConfirm={() => act('cancel', t.canceled)}
            />
          )}
          {canDelete && (
            <ConfirmDialog
              trigger={
                <Button variant="danger" icon={<Trash2 size={16} aria-hidden />}>
                  {t.delete}
                </Button>
              }
              title={t.deleteTitle(change.code)}
              description={t.deleteDescription}
              confirmLabel={t.delete}
              onConfirm={remove}
            />
          )}
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Info label={t.detailOwner}>{change.owner.name}</Info>
              <Info label={t.detailWindow}>{formatWindow(change.startsAt, change.endsAt)}</Info>
              <Info label={t.detailRisk}>{t.risk[change.risk]}</Info>
              <Info label={t.detailApproval}>{approvalSummary(change)}</Info>
            </dl>
          </Card>
          <Card>
            <CardHeader title={t.detailDescription} />
            <p className="text-body-md whitespace-pre-wrap text-on-surface">{change.description}</p>
          </Card>
          <Card>
            <CardHeader
              title={t.ticketsTitle}
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setDialog('tickets')}
                  icon={<Link2 size={16} aria-hidden />}
                >
                  {t.linkTickets}
                </Button>
              }
            />
            {change.tickets.length === 0 ? (
              <p className="text-body-md text-on-surface-variant">{t.ticketsEmpty}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-outline-variant">
                {change.tickets.map((ticket) => (
                  <li key={ticket.id} className="flex items-center gap-3 py-2">
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="font-mono text-mono-sm text-primary hover:underline"
                    >
                      {ticket.protocol}
                    </Link>
                    <span className="min-w-0 flex-1 truncate text-body-md text-on-surface">
                      {ticket.subject}
                    </span>
                    <TicketStatusBadge status={ticket.status} />
                    <IconButton
                      label={t.unlink(ticket.protocol)}
                      onClick={() => void unlink(ticket.id)}
                    >
                      <Unlink size={16} aria-hidden />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="self-start">
          <CardHeader title={t.historyTitle} />
          <ol className="flex flex-col gap-3">
            {[...change.events].reverse().map((e) => (
              <li key={e.id} className="flex flex-col border-l-2 border-outline-variant pl-3">
                <span className="text-body-md text-on-surface">
                  {t.history[e.action] ?? e.action}
                  {e.body ? `: ${e.body}` : ''}
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  {e.author ?? t.system} · {formatDateTime(e.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <ChangeFormDialog
        change={change}
        open={dialog === 'edit'}
        onOpenChange={(open) => setDialog(open ? 'edit' : null)}
        onSaved={(next) => void saved(next)}
      />
      <RequestApprovalDialog
        change={change}
        open={dialog === 'request'}
        onOpenChange={(open) => setDialog(open ? 'request' : null)}
        onDone={(next) => void saved(next, t.approvalRequested)}
      />
      <NoteDialog
        open={dialog === 'approve'}
        onOpenChange={(open) => setDialog(open ? 'approve' : null)}
        title={t.registerApprovalTitle}
        description={t.registerApprovalDescription}
        confirm={t.registerApproval}
        onSubmit={async (note) => {
          const next = await apiPost<Detail>(`/v1/changes/${id}/approve`, note ? { note } : {});
          await saved(next, t.approvalRegistered);
        }}
      />
      <LinkTicketsDialog
        change={change}
        open={dialog === 'tickets'}
        onOpenChange={(open) => setDialog(open ? 'tickets' : null)}
        onDone={(next) => void saved(next, t.ticketsLinked)}
      />
    </>
  );
}
