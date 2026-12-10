'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, buttonClasses } from '@/components/ui/button';
import { PasswordField, TextField } from '@/components/ui/field';
import { apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { FormError } from './auth-card';
import { applyApiError } from './form-errors';
import { DEFAULT_PASSWORD_MIN } from './password-pair';

const t = messages.auth;

const emailSchema = z.object({ email: z.string().trim().min(1, t.required.email) });
const resetSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, t.required.code),
    // O mínimo real vem da política; a API confere e devolve o erro no campo.
    password: z.string().min(8, t.passwordMin(8)).max(128),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: t.passwordsDiffer, path: ['confirm'] });

type EmailInput = z.infer<typeof emailSchema>;
type ResetInput = z.infer<typeof resetSchema>;

/** H02: pede o código por e-mail e, na mesma tela, informa código e nova senha. */
export function ForgotPasswordForm() {
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const emailForm = useForm<EmailInput>({ resolver: zodResolver(emailSchema) });
  const resetForm = useForm<ResetInput>({ resolver: zodResolver(resetSchema) });

  const requestCode = async (address: string) => {
    setError(null);
    await apiPost('/v1/auth/password/forgot', { email: address });
    setEmail(address);
    setStep('reset');
  };

  const submitEmail = emailForm.handleSubmit(async ({ email: address }) => {
    try {
      await requestCode(address);
    } catch (err) {
      setError(applyApiError(err, emailForm.setError, ['email']));
    }
  });

  const submitReset = resetForm.handleSubmit(async ({ code, password }) => {
    setError(null);
    try {
      await apiPost('/v1/auth/password/reset', { email, code, newPassword: password });
      setStep('done');
    } catch (err) {
      const message = applyApiError(err, resetForm.setError, ['code']);
      const fieldError = (
        err as { fields?: Array<{ field: string; message: string }> }
      ).fields?.find((f) => f.field === 'newPassword');
      if (fieldError) resetForm.setError('password', { message: fieldError.message });
      setError(fieldError ? null : message);
    }
  });

  if (step === 'done') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <h1 className="flex items-center gap-2 font-headline text-headline-md text-on-surface">
          <CheckCircle2 size={22} className="text-success" aria-hidden />
          {t.resetDoneTitle}
        </h1>
        <p className="text-body-md text-on-surface-variant">{t.resetDoneDescription}</p>
        <Link href="/login" className={buttonClasses()}>
          {t.goToLogin}
        </Link>
      </div>
    );
  }

  if (step === 'reset') {
    return (
      <form key="reset" onSubmit={submitReset} noValidate className="flex flex-col gap-5">
        <p className="flex items-start gap-2 rounded-control bg-secondary-container px-3 py-2 text-body-md text-on-secondary-container">
          <MailCheck size={18} className="mt-0.5 shrink-0" aria-hidden />
          {t.codeSent(email)}
        </p>
        <FormError message={error} />
        <TextField
          label={t.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          autoFocus
          error={resetForm.formState.errors.code?.message}
          {...resetForm.register('code')}
        />
        <PasswordField
          label={t.newPassword}
          autoComplete="new-password"
          hint={t.passwordMin(DEFAULT_PASSWORD_MIN)}
          error={resetForm.formState.errors.password?.message}
          {...resetForm.register('password')}
        />
        <PasswordField
          label={t.confirmPassword}
          autoComplete="new-password"
          error={resetForm.formState.errors.confirm?.message}
          {...resetForm.register('confirm')}
        />
        <Button type="submit" loading={resetForm.formState.isSubmitting}>
          {t.resetSubmit}
        </Button>
        <button
          type="button"
          className="self-start text-label-lg text-primary hover:underline"
          onClick={() =>
            void requestCode(email).catch((err: unknown) =>
              setError(applyApiError(err, resetForm.setError, [])),
            )
          }
        >
          {t.requestNewCode}
        </button>
      </form>
    );
  }

  return (
    <form key="email" onSubmit={submitEmail} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">{t.forgotTitle}</h1>
        <p className="text-body-md text-on-surface-variant">{t.forgotDescription}</p>
      </div>
      <FormError message={error} />
      <TextField
        label={t.email}
        type="email"
        autoComplete="email"
        placeholder={t.emailPlaceholder}
        autoFocus
        error={emailForm.formState.errors.email?.message}
        {...emailForm.register('email')}
      />
      <Button type="submit" loading={emailForm.formState.isSubmitting}>
        {t.sendCode}
      </Button>
    </form>
  );
}
