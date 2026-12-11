'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { STATUSES_KEY, type AdminTicketStatus } from './types';

const t = messages.ticketSettings;
const CATEGORIES = ['IN_PROGRESS', 'WAITING_REQUESTER', 'RESOLVED', 'CLOSED'] as const;

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(40, 'Use até 40 caracteres.'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB.'),
  category: z.enum(['OPEN', ...CATEGORIES]),
});
type FormInput = z.infer<typeof schema>;

/** H18: criar ou editar status (o "Aberto" só muda a cor). */
export function StatusDialog({
  status,
  open,
  onOpenChange,
}: {
  status: AdminTicketStatus | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: status?.name ?? '',
      color: status?.color ?? '#0F766E',
      category: status?.category ?? 'IN_PROGRESS',
    },
  });
  const errors = form.formState.errors;
  const system = status?.system ?? false;
  const locked = system || (status?.ticketCount ?? 0) > 0;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (status) {
        const body: Partial<FormInput> = { color: values.color };
        if (!system && values.name !== status.name) body.name = values.name;
        if (!locked && values.category !== status.category) body.category = values.category;
        await apiPatch(`/v1/settings/ticket-statuses/${status.id}`, body);
      } else {
        await apiPost('/v1/settings/ticket-statuses', values);
      }
      await queryClient.invalidateQueries({ queryKey: STATUSES_KEY });
      await queryClient.invalidateQueries({ queryKey: ['ticket-statuses'] });
      toast({ title: t.saved, tone: 'success' });
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'color', 'category']));
    }
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={status ? t.editTitle : t.createTitle}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.fieldName}
          required
          disabled={system}
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t.fieldColor}
          type="color"
          className="h-10 p-1"
          error={errors.color?.message}
          {...form.register('color')}
        />
        <SelectField
          label={t.fieldCategory}
          hint={t.categoryHint}
          disabled={locked}
          options={(system ? (['OPEN'] as const) : CATEGORIES).map((c) => ({
            value: c,
            label: t.category[c],
          }))}
          error={errors.category?.message}
          {...form.register('category')}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {messages.common.save}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
