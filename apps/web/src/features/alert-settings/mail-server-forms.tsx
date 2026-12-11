'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Save, Send, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPost, apiPut } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { MAIL_KEY, type MailSettings, type ProbeResult } from './types';

const t = messages.alertSettings;

const port = z
  .number({ error: 'Informe a porta.' })
  .int('Use um número inteiro.')
  .min(1, 'Porta entre 1 e 65535.')
  .max(65535, 'Porta entre 1 e 65535.');
const host = z.string().trim().min(1, 'Informe o host.');

const smtpSchema = z.object({
  enabled: z.boolean(),
  host,
  port,
  security: z.enum(['STARTTLS', 'SSL', 'NONE']),
  user: z.email('Informe o e-mail remetente.'),
  fromName: z.string().trim().min(1, 'Informe o nome de exibição.').max(120),
  password: z.string(),
});
type SmtpForm = z.infer<typeof smtpSchema>;

const imapSchema = z.object({
  enabled: z.boolean(),
  host,
  port,
  secure: z.boolean(),
  user: z.string().trim().min(1, 'Informe o usuário.'),
  password: z.string(),
});
type ImapForm = z.infer<typeof imapSchema>;

/** Resultado do "Testar conexão" (mensagem do servidor, sem a senha). */
function ProbeMessage({ result }: { result: ProbeResult | null }) {
  if (!result) return null;
  const Icon = result.ok ? CheckCircle2 : XCircle;
  return (
    <p
      role="status"
      className={`flex items-start gap-2 rounded-card p-3 text-body-md ${
        result.ok
          ? 'bg-success-container text-on-success-container'
          : 'bg-danger-container text-on-danger-container'
      }`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span className="break-words">{result.message}</span>
    </p>
  );
}

/** Sem senha digitada, a API mantém (e usa no teste) a senha guardada. */
const withPassword = <T extends { password: string }>(values: T) => {
  const { password, ...rest } = values;
  return password ? { ...rest, password } : rest;
};

function useServerForm<T extends { password: string }>(
  path: 'smtp' | 'imap',
  form: ReturnType<typeof useForm<T>>,
  savedTitle: string,
  fields: readonly string[],
) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [testing, setTesting] = useState(false);

  const save = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const saved = await apiPut<MailSettings>(`/v1/settings/mail/${path}`, withPassword(values));
      queryClient.setQueryData(MAIL_KEY, saved);
      form.setValue('password' as never, '' as never);
      toast({ title: savedTitle, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, form.setError, fields as never));
    }
  });
  const test = form.handleSubmit(async (values) => {
    setError(null);
    setProbe(null);
    setTesting(true);
    try {
      setProbe(await apiPost<ProbeResult>(`/v1/settings/mail/${path}/test`, withPassword(values)));
    } catch (err) {
      setError(applyApiError(err, form.setError, fields as never));
    } finally {
      setTesting(false);
    }
  });
  return { save, test, error, probe, testing };
}

/** H20: SMTP do sistema (sobrepõe o .env quando ativo). */
export function SmtpForm({ settings }: { settings: MailSettings }) {
  const current = settings.smtp;
  const form = useForm<SmtpForm>({
    resolver: zodResolver(smtpSchema),
    defaultValues: {
      enabled: current?.enabled ?? false,
      host: current?.host ?? '',
      port: current?.port ?? 587,
      security: current?.security ?? 'STARTTLS',
      user: current?.user ?? '',
      fromName: current?.fromName ?? 'Osiris',
      password: '',
    },
  });
  const errors = form.formState.errors;
  const { save, test, error, probe, testing } = useServerForm('smtp', form, t.smtpSaved, [
    'host',
    'port',
    'security',
    'user',
    'fromName',
    'password',
  ]);

  return (
    <Card>
      <CardHeader title={t.smtpTitle} description={t.smtpDescription} />
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <p className="text-body-sm text-on-surface-variant">
          {settings.active.smtp === 'custom' ? t.activeCustom : t.activeEnv}
        </p>
        <Checkbox
          label={t.smtpEnabled}
          description={t.smtpEnabledHint}
          {...form.register('enabled')}
        />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <TextField
            label={t.host}
            required
            error={errors.host?.message}
            {...form.register('host')}
          />
          <TextField
            label={t.port}
            type="number"
            inputMode="numeric"
            required
            error={errors.port?.message}
            {...form.register('port', { valueAsNumber: true })}
          />
          <SelectField
            label={t.security}
            options={(['STARTTLS', 'SSL', 'NONE'] as const).map((v) => ({
              value: v,
              label: t.securityOptions[v],
            }))}
            {...form.register('security')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t.user}
            type="email"
            required
            error={errors.user?.message}
            {...form.register('user')}
          />
          <TextField
            label={t.fromName}
            required
            error={errors.fromName?.message}
            {...form.register('fromName')}
          />
        </div>
        <TextField
          label={t.password}
          type="password"
          autoComplete="new-password"
          hint={current?.hasPassword ? t.passwordKept : t.passwordEmpty}
          error={errors.password?.message}
          {...form.register('password')}
        />
        <ProbeMessage result={probe} />
        <footer className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            loading={testing}
            onClick={() => void test()}
            icon={<Send size={16} aria-hidden />}
          >
            {t.test}
          </Button>
          <Button
            type="submit"
            loading={form.formState.isSubmitting}
            icon={<Save size={16} aria-hidden />}
          >
            {t.saveSmtp}
          </Button>
        </footer>
      </form>
    </Card>
  );
}

/** H13/H20: caixa de entrada das respostas (sem ela, recebimento desativado). */
export function ImapForm({ settings }: { settings: MailSettings }) {
  const current = settings.imap;
  const form = useForm<ImapForm>({
    resolver: zodResolver(imapSchema),
    defaultValues: {
      enabled: current?.enabled ?? false,
      host: current?.host ?? '',
      port: current?.port ?? 993,
      secure: current?.secure ?? true,
      user: current?.user ?? '',
      password: '',
    },
  });
  const errors = form.formState.errors;
  const { save, test, error, probe, testing } = useServerForm('imap', form, t.imapSaved, [
    'host',
    'port',
    'user',
    'password',
  ]);
  const inbound = settings.active.imap;

  return (
    <Card>
      <CardHeader title={t.imapTitle} description={t.imapDescription} />
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <p
          className={`text-body-sm ${inbound === 'disabled' ? 'rounded-card bg-warning-container p-3 text-on-warning-container' : 'text-on-surface-variant'}`}
        >
          {inbound === 'custom'
            ? t.inboundCustom
            : inbound === 'env'
              ? t.inboundEnv
              : t.inboundDisabled}
        </p>
        <Checkbox
          label={t.imapEnabled}
          description={t.imapEnabledHint}
          {...form.register('enabled')}
        />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField
            label={t.host}
            required
            error={errors.host?.message}
            {...form.register('host')}
          />
          <TextField
            label={t.port}
            type="number"
            inputMode="numeric"
            required
            error={errors.port?.message}
            {...form.register('port', { valueAsNumber: true })}
          />
        </div>
        <Checkbox label={t.imapSecure} {...form.register('secure')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t.imapUser}
            required
            error={errors.user?.message}
            {...form.register('user')}
          />
          <TextField
            label={t.password}
            type="password"
            autoComplete="new-password"
            hint={current?.hasPassword ? t.passwordKept : undefined}
            {...form.register('password')}
          />
        </div>
        <ProbeMessage result={probe} />
        <footer className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            loading={testing}
            onClick={() => void test()}
            icon={<Send size={16} aria-hidden />}
          >
            {t.test}
          </Button>
          <Button
            type="submit"
            loading={form.formState.isSubmitting}
            icon={<Save size={16} aria-hidden />}
          >
            {t.saveImap}
          </Button>
        </footer>
      </form>
    </Card>
  );
}
