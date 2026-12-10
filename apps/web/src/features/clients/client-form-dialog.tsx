'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { CLIENTS_QUERY_KEY, formatCnpj, maskCnpj, type ClientView } from './types';

const t = messages.clients;

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(160),
  cnpj: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, '').length === 14, 'O CNPJ tem 14 números.'),
  address: z.string().trim().max(300),
  notes: z.string().trim().max(4000),
  extraInfo: z
    .array(
      z.object({
        key: z.string().trim().min(1, 'Informe o nome do campo.').max(60),
        value: z.string().trim().max(500),
      }),
    )
    .max(50),
});
type FormInput = z.infer<typeof schema>;

/** H06: cadastrar ou editar cliente (CNPJ conferido pela API; erros voltam no campo). */
export function ClientFormDialog({
  client,
  open,
  onOpenChange,
  onSaved,
}: {
  client: ClientView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (client: ClientView) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: client?.name ?? '',
      cnpj: client ? formatCnpj(client.cnpj) : '',
      address: client?.address ?? '',
      notes: client?.notes ?? '',
      extraInfo: client?.extraInfo ?? [],
    },
  });
  const extra = useFieldArray({ control: form.control, name: 'extraInfo' });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const saved = client
        ? await apiPatch<ClientView>(`/v1/clients/${client.id}`, values)
        : await apiPost<ClientView>('/v1/clients', values);
      await queryClient.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
      toast({ title: client ? t.saved : t.created, tone: 'success' });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'cnpj', 'address', 'notes']));
    }
  });

  const cnpj = form.register('cnpj');

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={client ? t.editTitle : t.createTitle}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.name}
          required
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t.cnpj}
          required
          inputMode="numeric"
          placeholder="00.000.000/0001-00"
          error={errors.cnpj?.message}
          {...cnpj}
          onChange={(e) => {
            e.target.value = maskCnpj(e.target.value);
            void cnpj.onChange(e);
          }}
        />
        <TextField
          label={t.address}
          error={errors.address?.message}
          {...form.register('address')}
        />
        <TextAreaField
          label={t.notes}
          rows={3}
          placeholder={t.notesPlaceholder}
          error={errors.notes?.message}
          {...form.register('notes')}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label-lg text-on-surface">{t.extraInfo}</legend>
          {extra.fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <TextField
                label={t.extraKey}
                error={errors.extraInfo?.[index]?.key?.message}
                {...form.register(`extraInfo.${index}.key`)}
              />
              <TextField
                label={t.extraValue}
                error={errors.extraInfo?.[index]?.value?.message}
                {...form.register(`extraInfo.${index}.value`)}
              />
              <IconButton
                label={t.removeExtra(form.getValues(`extraInfo.${index}.key`))}
                onClick={() => extra.remove(index)}
              >
                <Trash2 size={16} aria-hidden />
              </IconButton>
            </div>
          ))}
          <Button
            variant="ghost"
            className="self-start"
            icon={<Plus size={16} aria-hidden />}
            onClick={() => extra.append({ key: '', value: '' })}
          >
            {t.addExtra}
          </Button>
        </fieldset>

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
