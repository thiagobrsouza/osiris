'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { CLIENTS_QUERY_KEY, type RequesterView } from './types';

const t = messages.clients;

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: z.email('E-mail inválido.'),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[\d\s()+-]*$/, 'Use só números, espaços e ( ) + -.'),
  sendInvite: z.boolean(),
});
type FormInput = z.infer<typeof schema>;

/** H07: adicionar ou editar requisitante (status Pendente até ativar pelo convite). */
export function RequesterFormDialog({
  clientId,
  requester,
  open,
  onOpenChange,
}: {
  clientId: string;
  requester: RequesterView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: requester?.name ?? '',
      email: requester?.email ?? '',
      phone: requester?.phone ?? '',
      sendInvite: true,
    },
  });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async ({ sendInvite, ...values }) => {
    setError(null);
    try {
      if (requester) await apiPatch(`/v1/requesters/${requester.id}`, values);
      else await apiPost(`/v1/clients/${clientId}/requesters`, { ...values, sendInvite });
      await queryClient.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
      toast({ title: requester ? t.requesterSaved : t.requesterCreated, tone: 'success' });
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'email', 'phone']));
    }
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={requester ? t.requesterEditTitle : t.requesterCreateTitle}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.requesterName}
          required
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t.requesterEmail}
          type="email"
          required
          error={errors.email?.message}
          {...form.register('email')}
        />
        <TextField
          label={t.requesterPhone}
          type="tel"
          placeholder="(11) 99999-0000"
          error={errors.phone?.message}
          {...form.register('phone')}
        />
        {!requester && (
          <Checkbox
            label={t.sendInvite}
            description={t.sendInviteHint}
            {...form.register('sendInvite')}
          />
        )}
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {requester ? t.requesterSave : t.requesterAdd}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
