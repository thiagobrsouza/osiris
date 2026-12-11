'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import type { TicketView } from '@/features/tickets/types';
import { apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { PORTAL_TICKETS_KEY } from './types';

const t = messages.portal;

const schema = z.object({
  subject: z.string().trim().min(1, 'Informe o assunto.').max(200, 'Use até 200 caracteres.'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  description: z.string().trim().min(1, 'Descreva o problema.'),
});
type FormInput = z.infer<typeof schema>;
const EMPTY: FormInput = { subject: '', priority: 'MEDIUM', description: '' };

/** H09: "Crítica" só o analista define. */
export function NewPortalTicketDialog({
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

  const close = (next: boolean) => {
    if (!next) {
      form.reset(EMPTY);
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const ticket = await apiPost<TicketView>('/v1/portal/tickets', values);
      await queryClient.invalidateQueries({ queryKey: PORTAL_TICKETS_KEY });
      toast({ title: t.created(ticket.protocol), tone: 'success' });
      close(false);
      onCreated(ticket);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['subject', 'priority', 'description']));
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
        <SelectField
          label={t.fieldUrgency}
          options={(['MEDIUM', 'HIGH', 'LOW'] as const).map((p) => ({
            value: p,
            label: t.urgency[p],
          }))}
          {...form.register('priority')}
        />
        <TextAreaField
          label={t.fieldDetails}
          hint={t.detailsHint}
          required
          rows={6}
          error={errors.description?.message}
          {...form.register('description')}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => close(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {t.send}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
