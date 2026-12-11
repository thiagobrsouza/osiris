'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { TicketStatusBadge } from '@/features/tickets/ticket-badges';
import type { TicketCategory } from '@/features/tickets/types';
import { apiRequest } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { FLOW_KEY, type AdminTicketStatus, type TicketFlow } from './types';

const t = messages.ticketSettings;

const days = z
  .number({ error: 'Informe um número inteiro de dias.' })
  .int('Use um número inteiro de dias.')
  .min(1, 'Use pelo menos 1 dia.')
  .max(90, 'Use no máximo 90 dias.');
const schema = z
  .object({
    reopenDays: days,
    firstTransition: z.object({ days, statusId: z.string() }),
    noResponse: z.object({ days, statusId: z.string() }),
    autoClose: z.object({ days, statusId: z.string(), notifyRequester: z.boolean() }),
  })
  .refine((v) => v.autoClose.days > v.noResponse.days, {
    path: ['autoClose', 'days'],
    message: 'Use mais dias que a etapa "sem retorno do requisitante".',
  });
type FormInput = z.infer<typeof schema>;

const FIELDS = [
  'reopenDays',
  'firstTransition.days',
  'firstTransition.statusId',
  'noResponse.days',
  'noResponse.statusId',
  'autoClose.days',
  'autoClose.statusId',
] as const;

function toForm(flow: TicketFlow): FormInput {
  return {
    reopenDays: flow.reopenDays,
    firstTransition: {
      days: flow.firstTransition.days,
      statusId: flow.firstTransition.statusId ?? '',
    },
    noResponse: { days: flow.noResponse.days, statusId: flow.noResponse.statusId ?? '' },
    autoClose: { ...flow.autoClose, statusId: flow.autoClose.statusId ?? '' },
  };
}

/** H18: as 3 etapas automáticas, com resumo do fluxo. */
export function FlowForm({
  flow,
  statuses,
}: {
  flow: TicketFlow;
  statuses: readonly AdminTicketStatus[];
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({ resolver: zodResolver(schema), values: toForm(flow) });
  const errors = form.formState.errors;
  const values = useWatch({ control: form.control });

  const options = (category: TicketCategory) =>
    statuses
      .filter((s) => s.category === category && s.active)
      .map((s) => ({ value: s.id, label: s.name }));
  const nameOf = (id: string | undefined) => statuses.find((s) => s.id === id)?.name ?? '—';
  const summary = [
    'Aberto',
    `${nameOf(values.firstTransition?.statusId)} (${values.firstTransition?.days ?? '?'}d)`,
    `${nameOf(values.noResponse?.statusId)} (${values.noResponse?.days ?? '?'}d)`,
    `${nameOf(values.autoClose?.statusId)} (${values.autoClose?.days ?? '?'}d)`,
  ].join(' → ');

  const submit = form.handleSubmit(async (input) => {
    setError(null);
    try {
      const saved = await apiRequest<TicketFlow>('PUT', '/v1/settings/ticket-flow', input);
      queryClient.setQueryData(FLOW_KEY, saved);
      toast({ title: t.flowSaved, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, form.setError, FIELDS));
    }
  });

  const daysField = (
    name: (typeof FIELDS)[number],
    label: string,
    error?: string,
    hint?: string,
  ) => (
    <TextField
      label={label}
      type="number"
      inputMode="numeric"
      min={1}
      max={90}
      hint={hint}
      error={error}
      {...form.register(name as 'reopenDays', { valueAsNumber: true })}
    />
  );
  const arrow = <ArrowDown size={18} className="mx-auto text-on-surface-variant" aria-hidden />;
  const stage = 'flex flex-col gap-3 rounded-card border border-outline-variant p-4';

  return (
    <Card>
      <CardHeader title={t.flowTitle} description={t.flowDescription} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <FormError message={error} />
        <section className={stage} aria-label={t.startTitle}>
          <h3 className="text-title-md font-headline text-on-surface">{t.startTitle}</h3>
          <p className="text-body-sm text-on-surface-variant">{t.startDescription}</p>
          <div className="self-start">
            <TicketStatusBadge status={{ name: `Aberto (${t.fixed})`, category: 'OPEN' }} />
          </div>
        </section>
        {arrow}
        <section className={stage} aria-label={t.firstTitle}>
          <h3 className="text-title-md font-headline text-on-surface">{t.firstTitle}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {daysField('firstTransition.days', t.firstDays, errors.firstTransition?.days?.message)}
            <SelectField
              label={t.targetStatus}
              options={options('IN_PROGRESS')}
              error={errors.firstTransition?.statusId?.message}
              {...form.register('firstTransition.statusId')}
            />
          </div>
        </section>
        {arrow}
        <section className={stage} aria-label={t.noResponseTitle}>
          <h3 className="text-title-md font-headline text-on-surface">{t.noResponseTitle}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {daysField(
              'noResponse.days',
              t.noResponseDays,
              errors.noResponse?.days?.message,
              t.noResponseHint,
            )}
            <SelectField
              label={t.targetStatus}
              options={options('WAITING_REQUESTER')}
              error={errors.noResponse?.statusId?.message}
              {...form.register('noResponse.statusId')}
            />
          </div>
        </section>
        {arrow}
        <section className={stage} aria-label={t.autoCloseTitle}>
          <h3 className="text-title-md font-headline text-on-surface">{t.autoCloseTitle}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {daysField('autoClose.days', t.autoCloseDays, errors.autoClose?.days?.message)}
            <SelectField
              label={t.targetStatus}
              options={options('CLOSED')}
              error={errors.autoClose?.statusId?.message}
              {...form.register('autoClose.statusId')}
            />
          </div>
          <Checkbox label={t.notifyRequester} {...form.register('autoClose.notifyRequester')} />
        </section>
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          {daysField('reopenDays', t.reopenDays, errors.reopenDays?.message)}
        </div>
        <p
          className="rounded-card bg-surface-low p-3 text-body-md text-on-surface"
          aria-live="polite"
        >
          {t.summary(summary)}
        </p>
        <Button type="submit" loading={form.formState.isSubmitting} className="self-end">
          {t.saveFlow}
        </Button>
      </form>
    </Card>
  );
}
