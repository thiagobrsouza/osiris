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
import { apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { catalogKey, type CatalogItem, type CatalogModel, type CatalogTab } from './types';

const t = messages.catalog;

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120, 'Use até 120 caracteres.'),
  notes: z.string().trim().max(2000, 'Use até 2000 caracteres.'),
  manufacturerId: z.string(),
  typeId: z.string(),
});
type FormInput = z.infer<typeof schema>;

/** H22: cadastrar/editar tipo, fabricante ou modelo (modelo pede fabricante e tipo). */
export function CatalogItemDialog({
  tab,
  item,
  open,
  onOpenChange,
  types,
  manufacturers,
}: {
  tab: CatalogTab;
  item: CatalogItem | CatalogModel | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: readonly CatalogItem[];
  manufacturers: readonly CatalogItem[];
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const isModel = tab === 'models';
  const model = isModel ? (item as CatalogModel | null) : null;
  const form = useForm<FormInput>({
    resolver: zodResolver(
      isModel
        ? schema.extend({
            manufacturerId: z.string().min(1, 'Escolha o fabricante.'),
            typeId: z.string().min(1, 'Escolha o tipo.'),
          })
        : schema,
    ),
    values: {
      name: item?.name ?? '',
      notes: item?.notes ?? '',
      manufacturerId: model?.manufacturer.id ?? '',
      typeId: model?.type.id ?? '',
    },
  });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async ({ manufacturerId, typeId, ...values }) => {
    setError(null);
    const body = isModel ? { ...values, manufacturerId, typeId } : values;
    try {
      if (item) await apiPatch(`/v1/catalog/${tab}/${item.id}`, body);
      else await apiPost(`/v1/catalog/${tab}`, body);
      await queryClient.invalidateQueries({ queryKey: ['catalog'] });
      await queryClient.invalidateQueries({ queryKey: catalogKey(tab) });
      toast({ title: t.saved, tone: 'success' });
      onOpenChange(false);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['name', 'notes', 'manufacturerId', 'typeId']));
    }
  });

  const options = (rows: readonly CatalogItem[]) =>
    rows.map((r) => ({ value: r.id, label: r.name }));

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t.editTitle[tab] : t.newItem[tab]}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <TextField
          label={t.fieldName}
          required
          error={errors.name?.message}
          {...form.register('name')}
        />
        {isModel && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label={t.fieldManufacturer}
              required
              placeholder={t.choose}
              options={options(manufacturers)}
              error={errors.manufacturerId?.message}
              {...form.register('manufacturerId')}
            />
            <SelectField
              label={t.fieldType}
              required
              placeholder={t.choose}
              options={options(types)}
              error={errors.typeId?.message}
              {...form.register('typeId')}
            />
          </div>
        )}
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
            {messages.common.save}
          </Button>
        </footer>
      </form>
    </FormDialog>
  );
}
