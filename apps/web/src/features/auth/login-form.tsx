'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { PasswordField, TextField } from '@/components/ui/field';
import { apiPost } from '@/lib/api';
import { homeFor, safeNext, useRefreshMe, type SessionUser } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { FormError } from './auth-card';
import { applyApiError } from './form-errors';

const t = messages.auth;

const credentialsSchema = z.object({
  email: z.string().trim().min(1, t.required.email),
  password: z.string().min(1, t.required.password),
});
type Credentials = z.infer<typeof credentialsSchema>;

const mfaSchema = z.object({ code: z.string().trim() });
type MfaInput = z.infer<typeof mfaSchema>;

type LoginResponse = { user: SessionUser } | { mfaRequired: true };

/** H01 + H04: e-mail e senha; se houver MFA, segunda etapa com código ou código de recuperação. */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const refreshMe = useRefreshMe();
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get('expired') ? t.sessionExpired : null,
  );

  const credentials = useForm<Credentials>({ resolver: zodResolver(credentialsSchema) });
  const mfa = useForm<MfaInput>({ resolver: zodResolver(mfaSchema), defaultValues: { code: '' } });

  const finish = async (user: SessionUser) => {
    await refreshMe();
    const next = safeNext(params.get('next'));
    const home = homeFor(user);
    router.replace(next && home !== '/profile?mfa=setup' ? next : home);
  };

  const submitCredentials = credentials.handleSubmit(async (values) => {
    setError(null);
    try {
      const result = await apiPost<LoginResponse>('/v1/auth/login', values);
      if ('mfaRequired' in result) {
        setStep('mfa');
        return;
      }
      await finish(result.user);
    } catch (err) {
      setError(applyApiError(err, credentials.setError, ['email', 'password']));
    }
  });

  const submitMfa = mfa.handleSubmit(async ({ code }) => {
    setError(null);
    const value = code.trim();
    if (useRecovery ? value.length < 8 : !/^\d{6}$/.test(value)) {
      mfa.setError('code', { message: useRecovery ? t.required.recoveryCode : t.required.code });
      return;
    }
    try {
      const result = await apiPost<{ user: SessionUser }>(
        '/v1/auth/mfa/verify',
        useRecovery ? { recoveryCode: value } : { code: value },
      );
      await finish(result.user);
    } catch (err) {
      const message = applyApiError(err, mfa.setError, []);
      if ((err as { code?: string }).code === 'MFA_ATTEMPTS_EXCEEDED') {
        setStep('credentials');
        credentials.resetField('password');
      }
      setError(message);
    }
  });

  if (step === 'mfa') {
    return (
      <form key="mfa" onSubmit={submitMfa} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 font-headline text-headline-md text-on-surface">
            <ShieldCheck size={20} className="text-primary" aria-hidden />
            {t.mfaTitle}
          </h1>
          <p className="text-body-md text-on-surface-variant">{t.mfaDescription}</p>
        </div>
        <FormError message={error} />
        <TextField
          key={useRecovery ? 'recovery' : 'totp'}
          label={useRecovery ? t.recoveryCode : t.mfaCode}
          hint={useRecovery ? t.recoveryCodeHint : undefined}
          inputMode={useRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          maxLength={useRecovery ? 20 : 6}
          placeholder={useRecovery ? 'abcd-efgh-jkmn' : '000000'}
          autoFocus
          error={mfa.formState.errors.code?.message}
          {...mfa.register('code')}
        />
        <Button type="submit" loading={mfa.formState.isSubmitting}>
          {t.verify}
        </Button>
        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            className="text-label-lg text-primary hover:underline"
            onClick={() => {
              setUseRecovery((v) => !v);
              mfa.reset({ code: '' });
            }}
          >
            {useRecovery ? t.useAppCode : t.useRecoveryCode}
          </button>
          <button
            type="button"
            className="text-label-lg text-on-surface-variant hover:text-on-surface"
            onClick={() => {
              setStep('credentials');
              setError(null);
            }}
          >
            {messages.common.back}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form key="credentials" onSubmit={submitCredentials} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">{t.loginTitle}</h1>
        <p className="text-body-md text-on-surface-variant">{t.loginDescription}</p>
      </div>
      <FormError message={error} />
      <TextField
        label={t.email}
        type="email"
        autoComplete="username"
        placeholder={t.emailPlaceholder}
        autoFocus
        error={credentials.formState.errors.email?.message}
        {...credentials.register('email')}
      />
      <div className="flex flex-col gap-1.5">
        <PasswordField
          label={t.password}
          autoComplete="current-password"
          error={credentials.formState.errors.password?.message}
          {...credentials.register('password')}
        />
        <Link
          href="/forgot-password"
          className="self-end text-label-lg text-primary hover:underline"
        >
          {t.forgotPassword}
        </Link>
      </div>
      <Button
        type="submit"
        loading={credentials.formState.isSubmitting}
        icon={<ArrowRight size={16} aria-hidden />}
        className="flex-row-reverse"
      >
        {t.signIn}
      </Button>
    </form>
  );
}
