'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { TextAreaField } from '@/components/ui/field';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { RiskBadge } from './change-badges';
import { formatWindow, type ChangeDetail } from './types';

const t = messages.changes;
type Decision = { decision: 'approve' | 'reject'; reason?: string };

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : messages.common.errorDescription;
}

/** Pedido de aprovação: resumo da mudança + Aprovar / Recusar (com motivo). */
export function ApprovalCard({
  change,
  onDecide,
}: {
  change: ChangeDetail;
  onDecide: (decision: Decision) => Promise<void>;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: Decision) => {
    if (decision.decision === 'reject' && !decision.reason) {
      setError('Informe o motivo da recusa.');
      return;
    }
    setBusy(decision.decision);
    setError(null);
    try {
      await onDecide(decision);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <article
      aria-label={`${change.code} ${change.title}`}
      className="flex flex-col gap-3 rounded-card border border-outline-variant bg-surface-lowest p-4 dark:bg-surface-low"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-mono-sm text-on-surface-variant">{change.code}</span>
        <RiskBadge risk={change.risk} />
      </div>
      <h3 className="font-headline text-title-md text-on-surface">{change.title}</h3>
      <p className="text-body-sm text-on-surface-variant">
        {t.requestedBy(change.owner.name, change.client.name)}
      </p>
      <p className="text-body-md text-on-surface">
        <span className="text-on-surface-variant">{t.detailWindow}: </span>
        {formatWindow(change.startsAt, change.endsAt)}
      </p>
      <p className="max-h-60 overflow-y-auto rounded-control bg-surface-low p-3 text-body-md whitespace-pre-wrap text-on-surface dark:bg-surface-high">
        {change.description}
      </p>
      <FormError message={error} />
      {rejecting && (
        <TextAreaField
          label={t.rejectReason}
          rows={3}
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {rejecting ? (
          <>
            <Button variant="secondary" onClick={() => setRejecting(false)}>
              {messages.common.cancel}
            </Button>
            <Button
              variant="danger"
              loading={busy === 'reject'}
              onClick={() => void decide({ decision: 'reject', reason: reason.trim() })}
            >
              {t.rejectSend}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              onClick={() => setRejecting(true)}
              icon={<X size={16} aria-hidden />}
            >
              {t.reject}
            </Button>
            <Button
              loading={busy === 'approve'}
              onClick={() => void decide({ decision: 'approve' })}
              icon={<Check size={16} aria-hidden />}
            >
              {t.approve}
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

export const PORTAL_CHANGES_KEY = ['portal', 'changes'] as const;

/** Portal: aprovações pendentes do requisitante (some quando não há nenhuma). */
export function PendingApprovals() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: PORTAL_CHANGES_KEY,
    queryFn: () => apiGet<ChangeDetail[]>('/v1/portal/changes'),
  });
  if (!query.data || query.data.length === 0) return null;
  return (
    <Card>
      <CardHeader title={t.pendingTitle} description={t.pendingDescription} />
      <div className="flex flex-col gap-3">
        {query.data.map((change) => (
          <ApprovalCard
            key={change.id}
            change={change}
            onDecide={async (decision) => {
              await apiPost(`/v1/portal/changes/${change.id}/decision`, decision);
              toast({
                title: decision.decision === 'approve' ? t.approvedToast : t.rejectedToast,
                tone: 'success',
              });
              await queryClient.invalidateQueries({ queryKey: PORTAL_CHANGES_KEY });
            }}
          />
        ))}
      </div>
    </Card>
  );
}

/** Link do e-mail (sem login): confere o token e registra a decisão. */
export function ChangeApprovalByLink({ token }: { token: string | null }) {
  const [done, setDone] = useState<Decision['decision'] | null>(null);
  const check = useQuery({
    queryKey: ['change-approval', token],
    queryFn: () => apiPost<ChangeDetail>('/v1/change-approval/check', { token }),
    enabled: !!token,
    retry: false,
  });
  const decide = useMutation({
    mutationFn: (decision: Decision) =>
      apiPost('/v1/change-approval/decision', { token, ...decision }),
    onSuccess: (_, decision) => setDone(decision.decision),
  });

  if (done) {
    return (
      <section className="flex flex-col gap-2 text-center" role="status">
        <h1 className="font-headline text-headline-md text-on-surface">{t.linkTitle}</h1>
        <p className="text-body-md text-on-surface-variant">
          {done === 'approve' ? t.linkDoneApproved : t.linkDoneRejected}
        </p>
      </section>
    );
  }
  if (!token || check.isError) {
    return (
      <ErrorState
        title={t.linkInvalidTitle}
        description={
          check.error instanceof ApiError
            ? check.error.message
            : 'Este link de aprovação não vale mais. O pedido pode já ter sido respondido.'
        }
      />
    );
  }
  if (!check.data) return <LoadingState />;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-headline text-headline-md text-on-surface">{t.linkTitle}</h1>
      <ApprovalCard
        change={check.data}
        onDecide={async (decision) => {
          await decide.mutateAsync(decision);
        }}
      />
    </section>
  );
}
