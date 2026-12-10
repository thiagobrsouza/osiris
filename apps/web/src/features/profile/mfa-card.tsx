'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { QrCode, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordField, TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPost } from '@/lib/api';
import { useRefreshMe, type SessionUser } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.profile;

interface Setup {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, messages.auth.required.code),
});
const disableSchema = z.object({
  password: z.string().min(1, messages.auth.required.password),
  code: z.string().trim().min(6, messages.auth.required.code),
});

/** Agrupa a chave em blocos de 4 para facilitar a digitação. */
export function formatSecret(secret: string): string {
  return secret
    .replace(/=+$/, '')
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

/** H04: ativar (QR + código + códigos de recuperação) e desativar (senha + código). */
export function MfaCard({ user }: { user: SessionUser }) {
  const toast = useToast();
  const refreshMe = useRefreshMe();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const enableForm = useForm({ resolver: zodResolver(codeSchema) });
  const disableForm = useForm({ resolver: zodResolver(disableSchema) });

  const start = async () => {
    setError(null);
    setStarting(true);
    try {
      setSetup(await apiPost<Setup>('/v1/me/mfa/setup'));
    } catch (err) {
      setError(applyApiError(err, enableForm.setError, []));
    } finally {
      setStarting(false);
    }
  };

  const confirm = enableForm.handleSubmit(async ({ code }) => {
    setError(null);
    try {
      const result = await apiPost<{ recoveryCodes: string[] }>('/v1/me/mfa/enable', { code });
      setSetup(null);
      setRecoveryCodes(result.recoveryCodes);
      enableForm.reset();
      toast({ title: t.mfaEnabled, tone: 'success' });
    } catch (err) {
      enableForm.setError('code', { message: applyApiError(err, enableForm.setError, []) ?? '' });
    }
  });

  const disable = disableForm.handleSubmit(async (values) => {
    setError(null);
    try {
      await apiPost('/v1/me/mfa/disable', values);
      setDisabling(false);
      disableForm.reset();
      await refreshMe();
      toast({ title: t.mfaDisabled, tone: 'success' });
    } catch (err) {
      setError(applyApiError(err, disableForm.setError, []));
    }
  });

  const finishRecovery = async () => {
    setRecoveryCodes(null);
    await refreshMe();
  };

  const enabled = user.mfaEnabled;

  return (
    <Card aria-labelledby="mfa-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="mfa-title"
            className="flex items-center gap-2 font-headline text-title-md text-on-surface"
          >
            <ShieldCheck size={18} className="text-primary" aria-hidden />
            {t.mfaTitle}
          </h2>
          <p className="text-body-sm text-on-surface-variant">{t.mfaDescription}</p>
        </div>
        <StatusBadge tone={enabled || recoveryCodes ? 'success' : 'neutral'}>
          {enabled || recoveryCodes ? t.mfaOn : t.mfaOff}
        </StatusBadge>
      </header>

      {user.mfaRequired && !enabled && !recoveryCodes && (
        <p
          role="alert"
          className="rounded-control bg-warning-container px-3 py-2 text-body-md text-on-warning-container"
        >
          {t.mfaRequiredBanner}
        </p>
      )}
      <FormError message={error} />

      {recoveryCodes && (
        <div className="flex flex-col gap-3 rounded-control border border-outline-variant p-4">
          <h3 className="font-headline text-title-md">{t.recoveryTitle}</h3>
          <p className="text-body-md text-on-surface-variant">{t.recoveryDescription}</p>
          <ul
            aria-label={t.recoveryTitle}
            className="grid grid-cols-2 gap-2 font-mono text-mono-sm sm:grid-cols-5"
          >
            {recoveryCodes.map((code) => (
              <li key={code} className="rounded-sm bg-surface-low px-2 py-1 text-center">
                {code}
              </li>
            ))}
          </ul>
          <Button className="self-end" onClick={() => void finishRecovery()}>
            {t.recoveryDone}
          </Button>
        </div>
      )}

      {!enabled && !setup && !recoveryCodes && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-surface-low px-4 py-3">
          <span className="text-body-md text-on-surface-variant">{t.mfaInactive}</span>
          <Button
            onClick={() => void start()}
            loading={starting}
            icon={<QrCode size={16} aria-hidden />}
          >
            {t.mfaEnable}
          </Button>
        </div>
      )}

      {setup && (
        <form onSubmit={confirm} noValidate className="flex flex-col gap-4 sm:flex-row">
          {/* QR code gerado pela própria API (data URL), sem serviço externo. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setup.qrCodeDataUrl}
            alt={t.mfaQrAlt}
            width={180}
            height={180}
            className="rounded-control border border-outline-variant bg-white p-2"
          />
          <div className="flex flex-1 flex-col gap-3">
            <span className="text-label-lg">{t.mfaStep1}</span>
            <div className="flex flex-col gap-1">
              <span className="text-body-sm text-on-surface-variant">{t.mfaManualKey}</span>
              <code className="rounded-sm bg-surface-low px-2 py-1 font-mono text-mono-sm break-all">
                {formatSecret(setup.secret)}
              </code>
            </div>
            <TextField
              label={t.mfaStep2}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              error={enableForm.formState.errors.code?.message}
              {...enableForm.register('code')}
            />
            <Button
              type="submit"
              className="self-start"
              loading={enableForm.formState.isSubmitting}
            >
              {t.mfaConfirm}
            </Button>
          </div>
        </form>
      )}

      {enabled && !recoveryCodes && !disabling && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-success-container px-4 py-3 text-on-success-container">
          <span className="text-body-md">{t.mfaActive}</span>
          {user.mfaRequired ? (
            <StatusBadge tone="neutral">{t.mfaLocked}</StatusBadge>
          ) : (
            <Button variant="secondary" onClick={() => setDisabling(true)}>
              {t.mfaDisable}
            </Button>
          )}
        </div>
      )}

      {disabling && (
        <form
          onSubmit={disable}
          noValidate
          className="flex flex-col gap-3 rounded-control border border-outline-variant p-4"
        >
          <h3 className="font-headline text-title-md">{t.mfaDisableTitle}</h3>
          <p className="text-body-md text-on-surface-variant">{t.mfaDisableDescription}</p>
          <PasswordField
            label={t.currentPassword}
            autoComplete="current-password"
            error={disableForm.formState.errors.password?.message}
            {...disableForm.register('password')}
          />
          <TextField
            label={messages.auth.mfaCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={20}
            error={disableForm.formState.errors.code?.message}
            {...disableForm.register('code')}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDisabling(false)}>
              {messages.common.cancel}
            </Button>
            <Button type="submit" variant="danger" loading={disableForm.formState.isSubmitting}>
              {t.mfaDisable}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
