'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import type { CatalogModel } from '@/features/catalog/types';
import { useClientOptions, useRequesterOptions } from '@/features/tickets/ticket-options';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { ASSET_STATUSES, ASSETS_QUERY_KEY, type AssetDetail } from './types';

const t = messages.assets;

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Informe o hostname ou nome.')
      .max(120, 'Use até 120 caracteres.'),
    clientId: z.string().min(1, 'Escolha o cliente.'),
    modelId: z.string().min(1, 'Escolha o modelo.'),
    ownerId: z.string(),
    serial: z.string().trim().max(120, 'Use até 120 caracteres.'),
    status: z.enum(['IN_OPERATION', 'MAINTENANCE']),
    entryDate: z.string().min(1, 'Informe a data de entrada.'),
    expiryDate: z.string(),
    notes: z.string().trim().max(4000, 'Use até 4000 caracteres.'),
  })
  .refine((v) => !v.expiryDate || !v.entryDate || v.expiryDate >= v.entryDate, {
    path: ['expiryDate'],
    message: 'A garantia não pode ser anterior à data de entrada.',
  });
type FormInput = z.infer<typeof schema>;
const FIELDS = [
  'name',
  'clientId',
  'modelId',
  'ownerId',
  'serial',
  'status',
  'entryDate',
  'expiryDate',
  'notes',
] as const;

export function useModelOptions(enabled = true) {
  return useQuery({
    queryKey: ['catalog', 'models'],
    queryFn: () => apiGet<CatalogModel[]>('/v1/catalog/models'),
    enabled,
    select: (models) =>
      models.map((m) => ({
        value: m.id,
        label: `${m.type.name} · ${m.manufacturer.name} ${m.name}`,
      })),
  });
}

const today = () => new Date().toLocaleDateString('en-CA');

/** H23: cadastrar/editar ativo (o patrimônio AST-n vem da API). */
export function AssetFormDialog({
  asset,
  open,
  onOpenChange,
  onSaved,
}: {
  asset: AssetDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (asset: AssetDetail) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: asset?.name ?? '',
      clientId: asset?.client.id ?? '',
      modelId: asset?.model.id ?? '',
      ownerId: asset?.owner?.id ?? '',
      serial: asset?.serial ?? '',
      status: asset?.status ?? 'IN_OPERATION',
      entryDate: asset?.entryDate ?? today(),
      expiryDate: asset?.expiryDate ?? '',
      notes: asset?.notes ?? '',
    },
  });
  const errors = form.formState.errors;
  const clientId = useWatch({ control: form.control, name: 'clientId' });
  const clients = useClientOptions(open);
  const models = useModelOptions(open);
  const owners = useRequesterOptions(open ? clientId : '');

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body = {
      ...values,
      ownerId: values.ownerId || null,
      expiryDate: values.expiryDate || null,
    };
    try {
      const saved = asset
        ? await apiPatch<AssetDetail>(`/v1/assets/${asset.id}`, body)
        : await apiPost<AssetDetail>('/v1/assets', body);
      await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
      toast({ title: t.saved, description: saved.code, tone: 'success' });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      setError(applyApiError(err, form.setError, FIELDS));
    }
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={asset ? t.editTitle : t.createTitle}
      description={asset ? asset.code : t.codeHint}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        {models.data?.length === 0 && <p className="text-body-sm text-warning">{t.noModels}</p>}
        <TextField
          label={t.fieldName}
          required
          error={errors.name?.message}
          {...form.register('name')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t.fieldClient}
            required
            placeholder={t.choose}
            options={clients.data ?? []}
            error={errors.clientId?.message}
            {...form.register('clientId', { onChange: () => form.setValue('ownerId', '') })}
          />
          <SelectField
            label={t.fieldModel}
            required
            placeholder={t.choose}
            options={models.data ?? []}
            error={errors.modelId?.message}
            {...form.register('modelId')}
          />
          <SelectField
            label={t.fieldOwner}
            disabled={!clientId}
            options={[
              { value: '', label: clientId ? t.noOwner : t.chooseClientFirst },
              ...(owners.data ?? []),
            ]}
            error={errors.ownerId?.message}
            {...form.register('ownerId')}
          />
          <TextField
            label={t.fieldSerial}
            error={errors.serial?.message}
            {...form.register('serial')}
          />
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
          <SelectField
            label={t.fieldStatus}
            options={ASSET_STATUSES.map((s) => ({ value: s, label: t.status[s] }))}
            {...form.register('status')}
          />
        </div>
        <TextAreaField
          label={t.fieldNotes}
          rows={3}
          error={errors.notes?.message}
          {...form.register('notes')}
        />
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
