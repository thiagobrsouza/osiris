'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiGet, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { API_TOKEN_SCOPES, type ApiTokenView } from './types';

const t = messages.apiTokens;

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Use pelo menos 3 caracteres.')
      .max(80, 'Use até 80 caracteres.'),
    scopes: z.array(z.enum(API_TOKEN_SCOPES)).min(1, 'Escolha pelo menos um escopo.'),
    allClients: z.boolean(),
    clientIds: z.array(z.string()),
    expiresOn: z.string(),
  })
  .superRefine((v, ctx) => {
    if (!v.allClients && v.clientIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientIds'],
        message: 'Escolha os clientes ou marque "Todos os clientes".',
      });
    }
  });
type FormInput = z.infer<typeof schema>;

/** Mostra o valor recém-criado uma única vez, com botão de copiar. */
function CreatedToken({ token, onDone }: { token: string; onDone: () => void }) {
  const toast = useToast();
  const copy = async () => {
    await navigator.clipboard.writeText(token);
    toast({ title: t.copied, tone: 'success' });
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-md text-on-surface">{t.createdDescription}</p>
      <div className="flex flex-col gap-1">
        <span className="text-label-lg text-on-surface">{t.tokenLabel}</span>
        <code
          aria-label={t.tokenLabel}
          className="rounded-control border border-outline-variant bg-surface-container p-3 font-mono text-mono-sm break-all select-all"
        >
          {token}
        </code>
      </div>
      <footer className="flex justify-end gap-2">
        <Button
          variant="secondary"
          icon={<Copy size={16} aria-hidden />}
          onClick={() => void copy()}
        >
          {t.copy}
        </Button>
        <Button onClick={onDone}>{t.done}</Button>
      </footer>
    </div>
  );
}

export function ApiTokenDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const clients = useQuery({
    queryKey: ['users', 'client-options'],
    queryFn: () => apiGet<Array<{ id: string; name: string }>>('/v1/users/client-options'),
    enabled: open,
  });
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', scopes: ['read'], allClients: false, clientIds: [], expiresOn: '' },
  });
  const [scopes, allClients, clientIds] = useWatch({
    control: form.control,
    name: ['scopes', 'allClients', 'clientIds'],
  });
  const errors = form.formState.errors;
  const toggleScope = (value: FormInput['scopes'][number], on: boolean) => {
    const current = form.getValues('scopes');
    form.setValue('scopes', on ? [...current, value] : current.filter((v) => v !== value), {
      shouldValidate: form.formState.isSubmitted,
    });
  };
  const toggleClient = (value: string, on: boolean) => {
    const current = form.getValues('clientIds');
    form.setValue('clientIds', on ? [...current, value] : current.filter((v) => v !== value), {
      shouldValidate: form.formState.isSubmitted,
    });
  };

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      form.reset();
      setCreated(null);
      setError(null);
    }
  };

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const result = await apiPost<{ token: string; apiToken: ApiTokenView }>('/v1/api-tokens', {
        name: values.name,
        scopes: values.scopes,
        allClients: values.allClients,
        clientIds: values.allClients ? [] : values.clientIds,
        expiresOn: values.expiresOn || null,
      });
      setCreated(result.token);
      onCreated();
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'scopes', 'clientIds', 'expiresOn']));
    }
  });

  return (
    <FormDialog open={open} onOpenChange={close} title={created ? t.createdTitle : t.formTitle}>
      {created ? (
        <CreatedToken token={created} onDone={() => close(false)} />
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormError message={error} />
          <TextField
            label={t.fieldName}
            required
            hint={t.nameHint}
            error={errors.name?.message}
            {...form.register('name')}
          />
          <fieldset className="flex flex-col gap-2 rounded-control border border-outline-variant p-3">
            <legend className="px-1 text-label-lg text-on-surface">{t.scopesLegend}</legend>
            {API_TOKEN_SCOPES.map((scope) => (
              <Checkbox
                key={scope}
                label={t.scopes[scope]}
                description={scope}
                checked={scopes.includes(scope)}
                onChange={(e) => toggleScope(scope, e.target.checked)}
              />
            ))}
            {errors.scopes?.message && (
              <p role="alert" className="text-body-sm text-danger">
                {errors.scopes.message}
              </p>
            )}
          </fieldset>
          <fieldset className="flex flex-col gap-2 rounded-control border border-outline-variant p-3">
            <legend className="px-1 text-label-lg text-on-surface">{t.clientsLegend}</legend>
            <Checkbox label={t.allClientsOption} {...form.register('allClients')} />
            {!allClients && (
              <div className="grid max-h-48 gap-2 overflow-y-auto pl-1 sm:grid-cols-2">
                {clients.data?.length === 0 && (
                  <p className="text-body-sm text-on-surface-variant">{t.noClientOptions}</p>
                )}
                {clients.data?.map((client) => (
                  <Checkbox
                    key={client.id}
                    label={client.name}
                    checked={clientIds.includes(client.id)}
                    onChange={(e) => toggleClient(client.id, e.target.checked)}
                  />
                ))}
              </div>
            )}
            {errors.clientIds?.message && (
              <p role="alert" className="text-body-sm text-danger">
                {errors.clientIds.message}
              </p>
            )}
          </fieldset>
          <TextField
            label={t.fieldExpires}
            type="date"
            hint={t.expiresHint}
            error={errors.expiresOn?.message}
            {...form.register('expiresOn')}
          />
          <footer className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => close(false)}>
              {t.cancel}
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {t.create}
            </Button>
          </footer>
        </form>
      )}
    </FormDialog>
  );
}
