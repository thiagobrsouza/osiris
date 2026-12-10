'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { PasswordField, TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { DEFAULT_PASSWORD_MIN } from '@/features/auth/password-pair';
import { apiPatch, apiPost } from '@/lib/api';
import { useRefreshMe, type SessionUser } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.profile;

const dataSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[\d\s()+-]*$/, 'Use só números, espaços e ( ) + -.'),
});
type DataInput = z.infer<typeof dataSchema>;

export function ProfileDataForm({ user }: { user: SessionUser }) {
  const toast = useToast();
  const refreshMe = useRefreshMe();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<DataInput>({
    resolver: zodResolver(dataSchema),
    defaultValues: { name: user.name, phone: user.phone ?? '' },
  });

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await apiPatch('/v1/me', values);
      await refreshMe();
      toast({ title: t.saved, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'phone']));
    }
  });

  return (
    <Card>
      <CardHeader title={t.dataTitle} description={t.dataDescription} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.name}
          autoComplete="name"
          required
          error={form.formState.errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t.phone}
          type="tel"
          autoComplete="tel"
          error={form.formState.errors.phone?.message}
          {...form.register('phone')}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-label-lg text-on-surface">{t.loginEmail}</span>
          <span className="rounded-control bg-surface-low px-3 py-2 text-body-md text-on-surface-variant">
            {user.email}
          </span>
        </div>
        <Button
          type="submit"
          className="self-end"
          loading={form.formState.isSubmitting}
          icon={<Save size={16} aria-hidden />}
        >
          {t.saveData}
        </Button>
      </form>
    </Card>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, messages.auth.required.password),
    newPassword: z.string().min(8, messages.auth.passwordMin(8)).max(128),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    message: messages.auth.passwordsDiffer,
    path: ['confirm'],
  });
type PasswordInput = z.infer<typeof passwordSchema>;

export function ChangePasswordForm() {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PasswordInput>({ resolver: zodResolver(passwordSchema) });

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(null);
    try {
      await apiPost('/v1/me/password', { currentPassword, newPassword });
      form.reset({ currentPassword: '', newPassword: '', confirm: '' });
      toast({ title: t.passwordUpdated, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, form.setError, ['currentPassword', 'newPassword']));
    }
  });

  return (
    <Card>
      <CardHeader title={t.passwordTitle} description={t.passwordDescription} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <PasswordField
          label={t.currentPassword}
          autoComplete="current-password"
          error={form.formState.errors.currentPassword?.message}
          {...form.register('currentPassword')}
        />
        <PasswordField
          label={messages.auth.newPassword}
          autoComplete="new-password"
          hint={messages.auth.passwordMin(DEFAULT_PASSWORD_MIN)}
          error={form.formState.errors.newPassword?.message}
          {...form.register('newPassword')}
        />
        <PasswordField
          label={messages.auth.confirmPassword}
          autoComplete="new-password"
          error={form.formState.errors.confirm?.message}
          {...form.register('confirm')}
        />
        <Button
          type="submit"
          className="self-end"
          loading={form.formState.isSubmitting}
          icon={<KeyRound size={16} aria-hidden />}
        >
          {t.updatePassword}
        </Button>
      </form>
    </Card>
  );
}
