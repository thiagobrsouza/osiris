'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { useAssigneeOptions, useClientOptions, useRequesterOptions } from './ticket-options';
import { PRIORITIES, TICKETS_QUERY_KEY, type TicketView } from './types';

const t = messages.tickets;

const schema = z.object({
  clientId: z.string().min(1, 'Escolha o cliente.'),
  requesterId: z.string().min(1, 'Escolha o requisitante.'),
  subject: z.string().trim().min(1, 'Informe o assunto.').max(200, 'Use até 200 caracteres.'),
  description: z.string().trim().min(1, 'Descreva o problema.'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  assigneeId: z.string(),
});
type FormInput = z.infer<typeof schema>;

const EMPTY: FormInput = {
  clientId: '',
  requesterId: '',
  subject: '',
  description: '',
  priority: 'MEDIUM',
  assigneeId: '',
};

/** H14: abrir chamado em nome de um requisitante (ativo vinculado: Fase 7). */
export function NewTicketDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (ticket: TicketView) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const errors = form.formState.errors;
  const clientId = useWatch({ control: form.control, name: 'clientId' });
  const clients = useClientOptions(open);
  const requesters = useRequesterOptions(clientId);
  const assignees = useAssigneeOptions(clientId);

  const close = (next: boolean) => {
    if (!next) {
      form.reset(EMPTY);
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async ({ assigneeId, ...values }) => {
    setError(null);
    try {
      const ticket = await apiPost<TicketView>('/v1/tickets', {
        ...values,
        assigneeId: assigneeId || null,
      });
      await queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
      toast({ title: t.created(ticket.protocol), tone: 'success' });
      close(false);
      onCreated(ticket);
    } catch (err) {
      setError(
        applyApiError(err, form.setError, [
          'clientId',
          'requesterId',
          'subject',
          'description',
          'priority',
          'assigneeId',
        ]),
      );
    }
  });

  return (
    <FormDialog open={open} onOpenChange={close} title={t.newTitle} description={t.newDescription}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.fieldSubject}
          required
          error={errors.subject?.message}
          {...form.register('subject')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t.fieldClient}
            required
            placeholder={t.chooseClient}
            options={clients.data ?? []}
            error={errors.clientId?.message}
            {...form.register('clientId', {
              onChange: () => {
                form.setValue('requesterId', '');
                form.setValue('assigneeId', '');
              },
            })}
          />
          <SelectField
            label={t.fieldRequester}
            required
            placeholder={t.chooseRequester}
            options={requesters.data ?? []}
            disabled={!clientId}
            error={errors.requesterId?.message}
            {...form.register('requesterId')}
          />
          <SelectField
            label={t.fieldPriority}
            options={PRIORITIES.map((p) => ({ value: p, label: t.priority[p] }))}
            {...form.register('priority')}
          />
          <SelectField
            label={t.fieldAssignee}
            placeholder={t.nobody}
            options={assignees.data ?? []}
            disabled={!clientId}
            error={errors.assigneeId?.message}
            {...form.register('assigneeId')}
          />
        </div>
        <TextAreaField
          label={t.fieldDescription}
          required
          rows={5}
          error={errors.description?.message}
          {...form.register('description')}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => close(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {t.create}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
