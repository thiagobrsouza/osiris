'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, buttonClasses } from '@/components/ui/button';
import { PasswordField } from '@/components/ui/field';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { apiPost } from '@/lib/api';
import { homeFor, useRefreshMe, type SessionUser } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { FormError } from './auth-card';
import { applyApiError } from './form-errors';
import { passwordPairSchema } from './password-pair';

const t = messages.auth;

type InviteCheck = { valid: true; name: string; passwordMinLength: number } | { valid: false };

function InvalidInvite() {
  return (
    <div role="alert" className="flex flex-col gap-4">
      <h1 className="flex items-center gap-2 font-headline text-headline-md text-on-surface">
        <AlertTriangle size={20} className="text-warning" aria-hidden />
        {t.activateInvalidTitle}
      </h1>
      <p className="text-body-md text-on-surface-variant">{t.activateInvalidDescription}</p>
      <Link href="/login" className={buttonClasses('secondary')}>
        {t.goToLogin}
      </Link>
    </div>
  );
}

function ActivatePasswordForm({ token, name, min }: { token: string; name: string; min: number }) {
  const router = useRouter();
  const refreshMe = useRefreshMe();
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => passwordPairSchema(min), [min]);
  const form = useForm({ resolver: zodResolver(schema) });

  const submit = form.handleSubmit(async ({ password }) => {
    setError(null);
    try {
      const { user } = await apiPost<{ user: SessionUser }>('/v1/auth/invite/accept', {
        token,
        password,
      });
      await refreshMe();
      router.replace(homeFor(user));
    } catch (err) {
      setError(applyApiError(err, form.setError, ['password']));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">{t.activateTitle}</h1>
        <p className="text-body-md text-on-surface-variant">{t.activateDescription(name)}</p>
      </div>
      <FormError message={error} />
      <PasswordField
        label={t.newPassword}
        autoComplete="new-password"
        hint={t.passwordMin(min)}
        autoFocus
        error={form.formState.errors.password?.message}
        {...form.register('password')}
      />
      <PasswordField
        label={t.confirmPassword}
        autoComplete="new-password"
        error={form.formState.errors.confirm?.message}
        {...form.register('confirm')}
      />
      <Button type="submit" loading={form.formState.isSubmitting}>
        {t.activateSubmit}
      </Button>
    </form>
  );
}

/** H03: confere o link do convite e define a senha. */
export function ActivateForm({ token }: { token: string | null }) {
  const check = useQuery({
    queryKey: ['invite', token],
    queryFn: () => apiPost<InviteCheck>('/v1/auth/invite/check', { token }),
    enabled: !!token && token.length >= 10,
    retry: false,
  });

  if (!token || token.length < 10) return <InvalidInvite />;
  if (check.isPending) return <LoadingState label={t.checking} />;
  if (check.isError) return <ErrorState onRetry={() => void check.refetch()} />;
  if (!check.data.valid) return <InvalidInvite />;
  return (
    <ActivatePasswordForm token={token} name={check.data.name} min={check.data.passwordMinLength} />
  );
}
