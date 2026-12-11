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
import {
  useAssigneeOptions,
  useClientOptions,
  useRequesterOptions,
} from '@/features/tickets/ticket-options';
import { apiPatch, apiPost } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import {
  CHANGE_RISKS,
  CHANGES_QUERY_KEY,
  fromLocalInput,
  toLocalInput,
  type ChangeDetail,
} from './types';

const t = messages.changes;

const schema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Informe o título da mudança.')
      .max(200, 'Use até 200 caracteres.'),
    clientId: z.string().min(1, 'Escolha o cliente.'),
    ownerId: z.string().min(1, 'Escolha o analista responsável.'),
    startsAt: z.string().min(1, 'Informe data e hora.'),
    endsAt: z.string().min(1, 'Informe data e hora.'),
    risk: z.enum(CHANGE_RISKS),
    approverId: z.string(),
    description: z
      .string()
      .trim()
      .min(10, 'Descreva a mudança e o plano de retorno.')
      .max(20_000, 'Use até 20.000 caracteres.'),
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, {
    path: ['endsAt'],
    message: 'O fim precisa ser depois do início.',
  });
type FormInput = z.infer<typeof schema>;
const FIELDS = [
  'title',
  'clientId',
  'ownerId',
  'startsAt',
  'endsAt',
  'risk',
  'approverId',
  'description',
] as const;

/** H27: registrar/editar GMUD (cliente e aprovador só no registro). */
export function ChangeFormDialog({
  change,
  open,
  onOpenChange,
  onSaved,
}: {
  change: ChangeDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (change: ChangeDetail) => void;
}) {
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      title: change?.title ?? '',
      clientId: change?.client.id ?? '',
      ownerId: change?.owner.id ?? me.data?.user.id ?? '',
      startsAt: change ? toLocalInput(change.startsAt) : '',
      endsAt: change ? toLocalInput(change.endsAt) : '',
      risk: change?.risk ?? 'MEDIUM',
      approverId: '',
      description: change?.description ?? '',
    },
  });
  const errors = form.formState.errors;
  const clientId = useWatch({ control: form.control, name: 'clientId' });
  const clients = useClientOptions(open && !change);
  const owners = useAssigneeOptions(open ? clientId : '');
  const approvers = useRequesterOptions(open && !change ? clientId : '');

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const common = {
      title: values.title,
      ownerId: values.ownerId,
      startsAt: fromLocalInput(values.startsAt),
      endsAt: fromLocalInput(values.endsAt),
      risk: values.risk,
      description: values.description,
    };
    try {
      const saved = change
        ? await apiPatch<ChangeDetail>(`/v1/changes/${change.id}`, common)
        : await apiPost<ChangeDetail>('/v1/changes', {
            ...common,
            clientId: values.clientId,
            approverId: values.approverId || null,
          });
      await queryClient.invalidateQueries({ queryKey: CHANGES_QUERY_KEY });
      toast({ title: change ? t.saved : t.created(saved.code), tone: 'success' });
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
      title={change ? t.editTitle : t.createTitle}
      description={change ? change.code : t.codeHint}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.fieldTitle}
          required
          error={errors.title?.message}
          {...form.register('title')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {change ? (
            <TextField label={t.fieldClient} value={change.client.name} disabled readOnly />
          ) : (
            <SelectField
              label={t.fieldClient}
              required
              options={[{ value: '', label: t.chooseClient }, ...(clients.data ?? [])]}
              error={errors.clientId?.message}
              {...form.register('clientId', {
                onChange: () => {
                  form.setValue('approverId', '');
                },
              })}
            />
          )}
          <SelectField
            label={t.fieldOwner}
            required
            disabled={!clientId}
            options={[{ value: '', label: t.chooseOwner }, ...(owners.data ?? [])]}
            error={errors.ownerId?.message}
            {...form.register('ownerId')}
          />
          <TextField
            label={t.fieldStart}
            type="datetime-local"
            required
            error={errors.startsAt?.message}
            {...form.register('startsAt')}
          />
          <TextField
            label={t.fieldEnd}
            type="datetime-local"
            required
            error={errors.endsAt?.message}
            {...form.register('endsAt')}
          />
          <SelectField
            label={t.fieldRisk}
            options={CHANGE_RISKS.map((r) => ({ value: r, label: t.risk[r] }))}
            {...form.register('risk')}
          />
          {!change && (
            <SelectField
              label={t.fieldApprover}
              disabled={!clientId}
              hint={t.approverHint}
              options={[{ value: '', label: t.noApprover }, ...(approvers.data ?? [])]}
              error={errors.approverId?.message}
              {...form.register('approverId')}
            />
          )}
        </div>
        <TextAreaField
          label={t.fieldDescription}
          rows={6}
          required
          error={errors.description?.message}
          {...form.register('description')}
        />
        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t.cancelAction}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {change ? t.saveEdit : t.save}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
