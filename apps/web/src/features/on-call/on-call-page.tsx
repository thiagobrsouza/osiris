'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, PhoneCall, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Checkbox, TextAreaField, TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { fromLocalInput, toLocalInput } from '@/features/changes/types';
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

const t = messages.onCall;
const QUERY_KEY = ['on-call'] as const;

interface Member {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: string;
}

export interface Shift {
  id: string;
  startsAt: string;
  endsAt: string;
  notes: string | null;
  members: Member[];
}

interface Panel {
  now: Shift[];
  items: Shift[];
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const formatWhen = (iso: string) => dateTime.format(new Date(iso));

/** Próxima janela noturna (19h de hoje, ou de amanhã se já passou das 19h) até 7h do dia seguinte. */
export function nightPreset(now = new Date()): { startsAt: Date; endsAt: Date } {
  const start = new Date(now);
  start.setHours(19, 0, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  end.setHours(7, 0, 0, 0);
  return { startsAt: start, endsAt: end };
}

/** Próximo fim de semana: sexta 19h até segunda 7h. */
export function weekendPreset(now = new Date()): { startsAt: Date; endsAt: Date } {
  const start = new Date(now);
  start.setDate(start.getDate() + ((5 - start.getDay() + 7) % 7));
  start.setHours(19, 0, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 3);
  end.setHours(7, 0, 0, 0);
  return { startsAt: start, endsAt: end };
}

function memberNames(shift: Shift): string {
  return shift.members.map((m) => m.name ?? '—').join(', ');
}

/** H29: escala de plantão; gerente/admin editam, a equipe interna consulta. */
export function OnCallPage() {
  const me = useMe();
  const queryClient = useQueryClient();
  const toast = useToast();
  const canManage = me.data?.permissions.includes('oncall:manage') ?? false;
  const [editing, setEditing] = useState<Shift | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: () => apiGet<Panel>('/v1/on-call') });
  // Referência de "agora" = hora da última consulta (o painel "De plantão agora" vem da API).
  const now = query.dataUpdatedAt;

  const openForm = (shift: Shift | null) => {
    setEditing(shift);
    setFormOpen(true);
  };
  const remove = async (shift: Shift) => {
    await apiDelete(`/v1/on-call/${shift.id}`);
    await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    toast({ title: t.removed, tone: 'success' });
  };

  const columns: Column<Shift>[] = [
    {
      key: 'period',
      header: t.colPeriod,
      cell: (s) => {
        const active = Date.parse(s.startsAt) <= now && Date.parse(s.endsAt) > now;
        const past = Date.parse(s.endsAt) <= now;
        return (
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">
              {formatWhen(s.startsAt)} → {formatWhen(s.endsAt)}
            </span>
            {active && <StatusBadge tone="success">{t.current}</StatusBadge>}
            {past && <StatusBadge tone="neutral">{t.past}</StatusBadge>}
          </span>
        );
      },
    },
    { key: 'members', header: t.colMembers, cell: memberNames },
    {
      key: 'notes',
      header: t.colNotes,
      className: 'max-w-xs',
      cell: (s) => <span className="break-words text-on-surface-variant">{s.notes}</span>,
    },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (s) => (
        <span className="flex justify-end gap-1">
          <IconButton label={`${t.edit}: ${formatWhen(s.startsAt)}`} onClick={() => openForm(s)}>
            <Pencil size={16} aria-hidden />
          </IconButton>
          <ConfirmDialog
            trigger={
              <IconButton label={`${t.remove}: ${formatWhen(s.startsAt)}`}>
                <Trash2 size={16} aria-hidden />
              </IconButton>
            }
            title={t.removeTitle}
            description={t.removeDescription}
            confirmLabel={t.remove}
            onConfirm={() => remove(s)}
          />
        </span>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          canManage && (
            <Button icon={<Plus size={16} aria-hidden />} onClick={() => openForm(null)}>
              {t.new}
            </Button>
          )
        }
      />

      <Card aria-label={t.nowTitle}>
        <CardHeader title={t.nowTitle} icon={<PhoneCall size={18} aria-hidden />} />
        {query.data && query.data.now.length === 0 && (
          <p className="text-body-md text-on-surface-variant">{t.nowEmpty}</p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {query.data?.now.flatMap((shift) =>
            shift.members.map((m) => (
              <li
                key={`${shift.id}-${m.id}`}
                className="flex flex-col gap-1 rounded-control border border-outline-variant p-3"
              >
                <span className="text-title-md text-on-surface">{m.name}</span>
                {m.phone && (
                  <a
                    href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}
                    className="text-body-md text-primary"
                  >
                    {m.phone}
                  </a>
                )}
                {m.email && <span className="text-body-sm text-on-surface-variant">{m.email}</span>}
                <span className="text-body-sm text-on-surface-variant">
                  {t.until(formatWhen(shift.endsAt))}
                </span>
              </li>
            )),
          )}
        </ul>
      </Card>

      <DataTable
        caption={t.listCaption}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(s) => s.id}
        loading={query.isPending}
        error={query.isError ? messages.common.errorDescription : null}
        onRetry={() => void query.refetch()}
        empty={{
          title: t.emptyTitle,
          description: canManage ? t.emptyDescription : t.emptyReadOnly,
        }}
      />

      {canManage && (
        <ShiftDialog
          shift={editing}
          open={formOpen}
          onOpenChange={setFormOpen}
          onSaved={async () => {
            setFormOpen(false);
            await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
            toast({ title: t.saved, tone: 'success' });
          }}
        />
      )}
    </>
  );
}

interface FormState {
  startsAt: string;
  endsAt: string;
  memberIds: string[];
  notes: string;
}

const fromShift = (shift: Shift | null): FormState =>
  shift
    ? {
        startsAt: toLocalInput(shift.startsAt),
        endsAt: toLocalInput(shift.endsAt),
        memberIds: shift.members.map((m) => m.id),
        notes: shift.notes ?? '',
      }
    : { startsAt: '', endsAt: '', memberIds: [], notes: '' };

function ShiftDialog({
  shift,
  open,
  onOpenChange,
  onSaved,
}: {
  shift: Shift | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const options = useQuery({
    queryKey: [...QUERY_KEY, 'members'],
    queryFn: () => apiGet<{ id: string; name: string | null }[]>('/v1/on-call/member-options'),
    enabled: open,
  });
  const [form, setForm] = useState<FormState>(() => fromShift(shift));
  const [lastShift, setLastShift] = useState<Shift | null>(shift);
  const [lastOpen, setLastOpen] = useState(open);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reabrir o diálogo (ou trocar o plantão) recarrega o formulário.
  if (shift !== lastShift || open !== lastOpen) {
    setLastShift(shift);
    setLastOpen(open);
    if (open) {
      setForm(fromShift(shift));
      setErrors({});
      setGeneral(null);
    }
  }

  const applyPreset = (preset: { startsAt: Date; endsAt: Date }) =>
    setForm((f) => ({
      ...f,
      startsAt: toLocalInput(preset.startsAt.toISOString()),
      endsAt: toLocalInput(preset.endsAt.toISOString()),
    }));
  const toggle = (id: string) =>
    setForm((f) => ({
      ...f,
      memberIds: f.memberIds.includes(id)
        ? f.memberIds.filter((m) => m !== id)
        : [...f.memberIds, id],
    }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (!form.startsAt) found.startsAt = t.requiredDateTime;
    if (!form.endsAt) found.endsAt = t.requiredDateTime;
    else if (form.startsAt && form.endsAt <= form.startsAt) found.endsAt = t.invalidEnd;
    if (form.memberIds.length === 0) found.memberIds = t.pickMember;
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setGeneral(null);
    try {
      const body = {
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
        memberIds: form.memberIds,
        notes: form.notes,
      };
      if (shift) await apiPut(`/v1/on-call/${shift.id}`, body);
      else await apiPost('/v1/on-call', body);
      await onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.fields.length) {
        setErrors(Object.fromEntries(error.fields.map((f) => [f.field, f.message])));
      } else {
        setGeneral(error instanceof ApiError ? error.message : messages.common.errorDescription);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={shift ? t.formEdit : t.formNew}
      description={t.formDescription}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label-lg text-on-surface-variant">{t.presets}:</span>
          <Button size="sm" variant="secondary" onClick={() => applyPreset(nightPreset())}>
            {t.presetNight}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => applyPreset(weekendPreset())}>
            {t.presetWeekend}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t.startsAt}
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
            error={errors.startsAt}
          />
          <TextField
            label={t.endsAt}
            type="datetime-local"
            required
            value={form.endsAt}
            onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
            error={errors.endsAt}
          />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label-lg text-on-surface">{t.members}</legend>
          <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
            {(options.data ?? []).map((o) => (
              <Checkbox
                key={o.id}
                label={o.name ?? '—'}
                checked={form.memberIds.includes(o.id)}
                onChange={() => toggle(o.id)}
              />
            ))}
          </div>
          {errors.memberIds && (
            <p role="alert" className="text-body-sm text-danger">
              {errors.memberIds}
            </p>
          )}
        </fieldset>
        <TextAreaField
          label={t.notes}
          hint={t.notesHint}
          value={form.notes}
          maxLength={500}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          error={errors.notes}
        />
        <FormError message={general} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" disabled={saving}>
            {t.save}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}
