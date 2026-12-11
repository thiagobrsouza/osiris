'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Unlink } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/components/ui/toast';
import { useModelOptions } from '@/features/assets/asset-form-dialog';
import { ASSETS_QUERY_KEY } from '@/features/assets/types';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { useClientOptions } from '@/features/tickets/ticket-options';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { LICENSES_QUERY_KEY, type LicenseDetail, type LicenseView } from './types';

const t = messages.licenses;

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Informe o software ou nome da licença.')
      .max(160, 'Use até 160 caracteres.'),
    serialKey: z.string().trim().max(200, 'Use até 200 caracteres.'),
    quantity: z
      .number({ error: 'Informe a quantidade.' })
      .int('Use um número inteiro.')
      .min(1, 'A quantidade mínima é 1.'),
    modelId: z.string().min(1, 'Escolha o modelo.'),
    clientId: z.string().min(1, 'Escolha o cliente.'),
    entryDate: z.string().min(1, 'Informe a data de entrada.'),
    expiryDate: z.string(),
    notes: z.string().trim().max(4000, 'Use até 4000 caracteres.'),
  })
  .refine((v) => !v.expiryDate || !v.entryDate || v.expiryDate >= v.entryDate, {
    path: ['expiryDate'],
    message: 'A expiração não pode ser anterior à data de entrada.',
  });
type FormInput = z.infer<typeof schema>;
const FIELDS = [
  'name',
  'serialKey',
  'quantity',
  'modelId',
  'clientId',
  'entryDate',
  'expiryDate',
  'notes',
] as const;

/** H24: cadastrar/editar licença; na edição, lista e desassocia os ativos. */
export function LicenseFormDialog({
  license,
  open,
  onOpenChange,
}: {
  license: LicenseView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const clients = useClientOptions(open);
  const models = useModelOptions(open);
  const detail = useQuery({
    queryKey: [...LICENSES_QUERY_KEY, 'detail', license?.id],
    queryFn: () => apiGet<LicenseDetail>(`/v1/licenses/${license!.id}`),
    enabled: open && license !== null,
  });
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: license?.name ?? '',
      serialKey: license?.serialKey ?? '',
      quantity: license?.quantity ?? 1,
      modelId: license?.model.id ?? '',
      clientId: license?.client.id ?? '',
      entryDate: license?.entryDate ?? new Date().toLocaleDateString('en-CA'),
      expiryDate: license?.expiryDate ?? '',
      notes: license?.notes ?? '',
    },
  });
  const errors = form.formState.errors;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: LICENSES_QUERY_KEY });
    await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
  };
  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body = { ...values, expiryDate: values.expiryDate || null };
    try {
      if (license) await apiPatch(`/v1/licenses/${license.id}`, body);
      else await apiPost('/v1/licenses', body);
      await refresh();
      toast({ title: t.saved, tone: 'success' });
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, FIELDS));
    }
  });
  const unassign = async (assetId: string) => {
    try {
      await apiDelete(`/v1/licenses/${license!.id}/assets/${assetId}`);
      await refresh();
      toast({ title: t.unassigned, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={license ? t.editTitle : t.createTitle}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.fieldName}
          required
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t.fieldKey}
          className="font-mono"
          error={errors.serialKey?.message}
          {...form.register('serialKey')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t.fieldClient}
            required
            placeholder={t.choose}
            options={clients.data ?? []}
            error={errors.clientId?.message}
            {...form.register('clientId')}
          />
          <SelectField
            label={t.fieldModel}
            required
            placeholder={t.choose}
            options={models.data ?? []}
            error={errors.modelId?.message}
            {...form.register('modelId')}
          />
          <TextField
            label={t.fieldQuantity}
            type="number"
            inputMode="numeric"
            min={1}
            required
            error={errors.quantity?.message}
            {...form.register('quantity', { valueAsNumber: true })}
          />
          <span />
          <TextField
            label={t.fieldEntry}
            type="date"
            required
            error={errors.entryDate?.message}
            {...form.register('entryDate')}
          />
          <TextField
            label={t.fieldExpiry}
            type="date"
            error={errors.expiryDate?.message}
            {...form.register('expiryDate')}
          />
        </div>
        <TextAreaField
          label={t.fieldNotes}
          rows={3}
          error={errors.notes?.message}
          {...form.register('notes')}
        />
        {license && (
          <section aria-label={t.linkedAssets} className="flex flex-col gap-2">
            <h3 className="text-label-lg text-on-surface">{t.linkedAssets}</h3>
            {detail.data && detail.data.assets.length === 0 && (
              <p className="text-body-sm text-on-surface-variant">{t.noLinkedAssets}</p>
            )}
            <ul className="flex flex-col divide-y divide-outline-variant">
              {detail.data?.assets.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="text-body-md text-on-surface">
                    <span className="font-mono text-mono-sm">{a.code}</span> {a.name}
                  </span>
                  <IconButton label={t.unassign(a.code)} onClick={() => void unassign(a.id)}>
                    <Unlink size={16} aria-hidden />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {t.save}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
