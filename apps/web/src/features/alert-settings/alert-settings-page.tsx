'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, TextAreaField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiGet, apiPut } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { ImapForm, SmtpForm } from './mail-server-forms';
import { ALERTS_KEY, MAIL_KEY, type AlertSettings, type MailSettings } from './types';

const t = messages.alertSettings;

const days = z
  .number({ error: 'Informe um número inteiro de dias.' })
  .int('Use um número inteiro de dias.')
  .min(1, 'Use pelo menos 1 dia.')
  .max(365, 'Use no máximo 365 dias.');
const marks = z.object({ first: days, final: days }).refine((v) => v.first > v.final, {
  path: ['final'],
  message: 'O reforço final precisa ser mais perto do vencimento que o primeiro aviso.',
});
const schema = z.object({
  licenses: marks,
  assets: marks,
  managers: z.boolean(),
  analysts: z.boolean(),
  admins: z.boolean(),
  extraEmails: z
    .string()
    .refine(
      (v) => splitEmails(v).every((e) => z.email().safeParse(e).success),
      'Confira os e-mails: use um por linha.',
    ),
});
type FormInput = z.infer<typeof schema>;

function splitEmails(value: string): string[] {
  return value
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

/** H20/H25: prazos dos dois marcos por tipo e destinatários. */
function AlertsForm({ alerts }: { alerts: AlertSettings }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      licenses: alerts.licenses,
      assets: alerts.assets,
      ...alerts.recipients,
      extraEmails: alerts.recipients.extraEmails.join('\n'),
    },
  });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body: AlertSettings = {
      licenses: values.licenses,
      assets: values.assets,
      recipients: {
        managers: values.managers,
        analysts: values.analysts,
        admins: values.admins,
        extraEmails: splitEmails(values.extraEmails),
      },
    };
    try {
      queryClient.setQueryData(
        ALERTS_KEY,
        await apiPut<AlertSettings>('/v1/settings/alerts', body),
      );
      toast({ title: t.alertsSaved, tone: 'success' });
    } catch (err) {
      setError(
        applyApiError(err, form.setError, [
          'licenses.first',
          'licenses.final',
          'assets.first',
          'assets.final',
        ]),
      );
    }
  });

  const pair = (kind: 'licenses' | 'assets', title: string) => (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-card border border-outline-variant p-4"
    >
      <h3 className="font-headline text-title-md text-on-surface">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={t.first}
          type="number"
          inputMode="numeric"
          min={1}
          error={errors[kind]?.first?.message}
          {...form.register(`${kind}.first`, { valueAsNumber: true })}
        />
        <TextField
          label={t.final}
          type="number"
          inputMode="numeric"
          min={1}
          error={errors[kind]?.final?.message}
          {...form.register(`${kind}.final`, { valueAsNumber: true })}
        />
      </div>
    </section>
  );

  return (
    <Card>
      <CardHeader title={t.alertsTitle} description={t.alertsDescription} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <div className="grid gap-4 lg:grid-cols-2">
          {pair('licenses', t.licensesTitle)}
          {pair('assets', t.assetsTitle)}
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-label-lg text-on-surface">{t.recipientsTitle}</legend>
          <p className="text-body-sm text-on-surface-variant">{t.recipientsHint}</p>
          <Checkbox label={t.managers} {...form.register('managers')} />
          <Checkbox label={t.analysts} {...form.register('analysts')} />
          <Checkbox label={t.admins} {...form.register('admins')} />
          <TextAreaField
            label={t.extraEmails}
            rows={3}
            error={errors.extraEmails?.message}
            {...form.register('extraEmails')}
          />
        </fieldset>
        <Button
          type="submit"
          className="self-end"
          loading={form.formState.isSubmitting}
          icon={<Save size={16} aria-hidden />}
        >
          {t.saveAlerts}
        </Button>
      </form>
    </Card>
  );
}

/** Configurações › Definições de alerta (H20, H25; admin e gerente). */
export function AlertSettingsPage() {
  const me = useMe();
  const allowed = me.data?.permissions.includes('settings:system') ?? false;
  const mail = useQuery({
    queryKey: MAIL_KEY,
    queryFn: () => apiGet<MailSettings>('/v1/settings/mail'),
    enabled: allowed,
  });
  const alerts = useQuery({
    queryKey: ALERTS_KEY,
    queryFn: () => apiGet<AlertSettings>('/v1/settings/alerts'),
    enabled: allowed,
  });

  if (me.data && !allowed)
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>
      {mail.isError || alerts.isError ? (
        <ErrorState onRetry={() => void Promise.all([mail.refetch(), alerts.refetch()])} />
      ) : mail.data && alerts.data ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-6">
            <SmtpForm settings={mail.data} />
            <ImapForm settings={mail.data} />
          </div>
          <div className="self-start">
            <AlertsForm alerts={alerts.data} />
          </div>
        </div>
      ) : (
        <LoadingState />
      )}
    </>
  );
}
