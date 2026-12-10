'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Mail, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { INTERNAL_ROLES, type ClientOption, type InternalUser } from './types';

const t = messages.users;

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: z.email('E-mail inválido.'),
  role: z.enum(['ADMIN', 'MANAGER', 'ANALYST']),
  status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE', 'ARCHIVED', 'ANONYMIZED']),
  allClients: z.boolean(),
  clientIds: z.array(z.string()),
  mfaRequired: z.boolean(),
  sendInvite: z.boolean(),
});
type FormInput = z.infer<typeof schema>;

const FIELDS = ['name', 'email', 'role', 'status', 'clientIds'] as const;

export const USERS_QUERY_KEY = ['users'] as const;

/** H05: cadastrar ou editar usuário interno. */
export function UserFormDialog({
  user,
  open,
  onOpenChange,
}: {
  /** null = novo usuário. */
  user: InternalUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const editing = user !== null;
  const options = useQuery({
    queryKey: ['users', 'client-options'],
    queryFn: () => apiGet<ClientOption[]>('/v1/users/client-options'),
    enabled: open,
  });

  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    values: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      role: user?.role ?? 'ANALYST',
      status: user?.status ?? 'PENDING',
      allClients: user ? user.allClients : true,
      clientIds: user?.clients.map((c) => c.id) ?? [],
      mfaRequired: user?.mfaRequired ?? false,
      sendInvite: true,
    },
  });
  const role = useWatch({ control: form.control, name: 'role' });
  const allClients = useWatch({ control: form.control, name: 'allClients' });
  const clientIds = useWatch({ control: form.control, name: 'clientIds' });
  const status = useWatch({ control: form.control, name: 'status' });

  const done = async (title: string) => {
    await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    toast({ title, tone: 'success' });
  };

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const clients = {
      allClients: values.allClients,
      clientIds: values.allClients ? [] : values.clientIds,
    };
    try {
      if (editing) {
        await apiPatch(`/v1/users/${user.id}`, {
          name: values.name,
          email: values.email,
          role: values.role,
          ...(user.status === 'PENDING' || values.status === user.status
            ? {}
            : { status: values.status }),
          mfaRequired: values.mfaRequired,
          ...clients,
        });
        await done(t.saved);
      } else {
        await apiPost('/v1/users', {
          name: values.name,
          email: values.email,
          role: values.role,
          mfaRequired: values.mfaRequired,
          sendInvite: values.sendInvite,
          ...clients,
        });
        await done(t.created);
      }
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, FIELDS));
    }
  });

  const resend = useMutation({
    mutationFn: () => apiPost(`/v1/users/${user!.id}/invite`),
    onSuccess: () => toast({ title: t.inviteSent, tone: 'success' }),
    onError: (err) => setError(applyApiError(err, form.setError, [])),
  });

  const toggleClient = (id: string, checked: boolean) => {
    const next = checked ? [...clientIds, id] : clientIds.filter((c) => c !== id);
    form.setValue('clientIds', next, { shouldDirty: true });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t.editTitle : t.createTitle}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t.name}
            required
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <TextField
            label={t.email}
            type="email"
            required
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <SelectField
            label={t.role}
            options={INTERNAL_ROLES.map((r) => ({ value: r, label: messages.roles[r] }))}
            error={form.formState.errors.role?.message}
            {...form.register('role')}
          />
          {editing &&
            (status === 'PENDING' ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-label-lg text-on-surface">{t.statusField}</span>
                <span className="rounded-control bg-surface-low px-3 py-2 text-body-md">
                  {t.status.PENDING}
                </span>
                <span className="text-body-sm text-on-surface-variant">{t.pendingHint}</span>
              </div>
            ) : (
              <SelectField
                label={t.statusField}
                hint={status !== 'ACTIVE' ? t.archiveWarning : undefined}
                options={(['ACTIVE', 'INACTIVE', 'ARCHIVED'] as const).map((s) => ({
                  value: s,
                  label: t.status[s],
                }))}
                error={form.formState.errors.status?.message}
                {...form.register('status')}
              />
            ))}
        </div>

        <fieldset className="flex flex-col gap-2 rounded-control border border-outline-variant p-3">
          <legend className="px-1 text-label-lg text-on-surface">{t.clientsLegend}</legend>
          {role === 'ADMIN' ? (
            <p className="text-body-sm text-on-surface-variant">{t.adminSeesAll}</p>
          ) : (
            <>
              <Checkbox label={t.allClientsOption} {...form.register('allClients')} />
              {!allClients && (
                <div className="grid max-h-48 gap-2 overflow-y-auto pl-1 sm:grid-cols-2">
                  {options.data?.length === 0 && (
                    <p className="text-body-sm text-on-surface-variant">{t.noClientOptions}</p>
                  )}
                  {options.data?.map((client) => (
                    <Checkbox
                      key={client.id}
                      label={client.name}
                      checked={clientIds.includes(client.id)}
                      onChange={(e) => toggleClient(client.id, e.target.checked)}
                    />
                  ))}
                </div>
              )}
              {form.formState.errors.clientIds?.message && (
                <p role="alert" className="text-body-sm text-danger">
                  {form.formState.errors.clientIds.message}
                </p>
              )}
            </>
          )}
        </fieldset>

        <Checkbox
          label={t.mfaRequired}
          description={t.mfaRequiredHint}
          {...form.register('mfaRequired')}
        />
        {!editing && (
          <Checkbox
            label={t.sendInvite}
            description={t.sendInviteHint}
            {...form.register('sendInvite')}
          />
        )}

        {editing && (user.status === 'INACTIVE' || user.status === 'ARCHIVED') && (
          <ConfirmDialog
            trigger={
              <Button
                variant="danger"
                className="self-start"
                icon={<EyeOff size={16} aria-hidden />}
              >
                {messages.privacy.button}
              </Button>
            }
            title={messages.privacy.title}
            description={messages.privacy.description}
            confirmLabel={messages.privacy.confirm}
            confirmationText={messages.privacy.confirmWord}
            onConfirm={async () => {
              await apiPost(`/v1/users/${user.id}/anonymize`);
              await done(messages.privacy.done);
              onOpenChange(false);
            }}
          />
        )}
        {editing && (user.status === 'PENDING' || user.mfaEnabled) && (
          <div className="flex flex-wrap gap-2">
            {user.status === 'PENDING' && (
              <Button
                variant="secondary"
                onClick={() => resend.mutate()}
                loading={resend.isPending}
                icon={<Mail size={16} aria-hidden />}
              >
                {t.resendInvite}
              </Button>
            )}
            {user.mfaEnabled && (
              <ConfirmDialog
                trigger={
                  <Button variant="secondary" icon={<ShieldOff size={16} aria-hidden />}>
                    {t.resetMfa}
                  </Button>
                }
                title={t.resetMfa}
                description={t.resetMfaDescription}
                confirmLabel={t.resetMfa}
                onConfirm={async () => {
                  await apiPost(`/v1/users/${user.id}/mfa/reset`);
                  await done(t.resetMfaDone);
                  onOpenChange(false);
                }}
              />
            )}
          </div>
        )}

        <footer className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {editing ? t.save : t.create}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
