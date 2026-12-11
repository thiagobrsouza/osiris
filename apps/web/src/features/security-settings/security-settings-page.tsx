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
import { TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiGet, apiPut } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.securitySettings;
const KEY = ['settings', 'security'] as const;

const int = (min: number, max: number, minMsg: string, maxMsg: string) =>
  z
    .number({ error: 'Informe um número.' })
    .int('Use um número inteiro.')
    .min(min, minMsg)
    .max(max, maxMsg);

const schema = z.object({
  passwordMinLength: int(
    12,
    64,
    'A senha mínima precisa ter pelo menos 12 caracteres.',
    'Use no máximo 64 caracteres.',
  ),
  sessionIdleMinutes: int(
    5,
    1440,
    'Use pelo menos 5 minutos.',
    'Use no máximo 1.440 minutos (24 horas).',
  ),
  maxLoginAttempts: int(3, 20, 'Use pelo menos 3 tentativas.', 'Use no máximo 20 tentativas.'),
  lockMinutes: int(1, 1440, 'Use pelo menos 1 minuto.', 'Use no máximo 1.440 minutos (24 horas).'),
});
type Settings = z.infer<typeof schema>;
const FIELDS = [
  'passwordMinLength',
  'sessionIdleMinutes',
  'maxLoginAttempts',
  'lockMinutes',
] as const;

function SecurityForm({ settings }: { settings: Settings }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Settings>({ resolver: zodResolver(schema), values: settings });
  const errors = form.formState.errors;
  const number = (name: (typeof FIELDS)[number]) => form.register(name, { valueAsNumber: true });

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      queryClient.setQueryData(KEY, await apiPut<Settings>('/v1/settings/security', values));
      toast({ title: t.saved, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, form.setError, FIELDS));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormError message={error} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title={t.passwordTitle} />
          <TextField
            label={t.passwordMinLength}
            type="number"
            inputMode="numeric"
            hint={t.passwordHint}
            error={errors.passwordMinLength?.message}
            {...number('passwordMinLength')}
          />
        </Card>
        <Card>
          <CardHeader title={t.sessionTitle} />
          <TextField
            label={t.sessionIdleMinutes}
            type="number"
            inputMode="numeric"
            hint={t.sessionHint}
            error={errors.sessionIdleMinutes?.message}
            {...number('sessionIdleMinutes')}
          />
        </Card>
        <Card>
          <CardHeader title={t.lockTitle} />
          <div className="flex flex-col gap-4">
            <TextField
              label={t.maxLoginAttempts}
              type="number"
              inputMode="numeric"
              hint={t.attemptsHint}
              error={errors.maxLoginAttempts?.message}
              {...number('maxLoginAttempts')}
            />
            <TextField
              label={t.lockMinutes}
              type="number"
              inputMode="numeric"
              hint={t.lockHint}
              error={errors.lockMinutes?.message}
              {...number('lockMinutes')}
            />
          </div>
        </Card>
      </div>
      <Button
        type="submit"
        className="self-end"
        loading={form.formState.isSubmitting}
        icon={<Save size={16} aria-hidden />}
      >
        {t.save}
      </Button>
    </form>
  );
}

/** Configurações › Segurança (H20, só admin). */
export function SecuritySettingsPage() {
  const me = useMe();
  const allowed = me.data?.permissions.includes('settings:security') ?? false;
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => apiGet<Settings>('/v1/settings/security'),
    enabled: allowed,
  });
  if (me.data && !allowed) {
    return <EmptyState title={t.forbiddenTitle} description={t.forbiddenDescription} />;
  }
  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {me.data && <SettingsTabs role={me.data.user.role} />}
      </section>
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data ? (
        <SecurityForm settings={query.data} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
