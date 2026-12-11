'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { ASSETS_QUERY_KEY, type AssetsPage } from '@/features/assets/types';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { LicenseSituationBadge } from './license-badges';
import { LICENSES_QUERY_KEY, type LicensesPage } from './types';

const t = messages.licenses;

export interface PickItem {
  id: string;
  label: string;
  hint?: React.ReactNode;
  disabled?: boolean;
}

/** Lista com busca e caixas de seleção (base dos dois diálogos de associação). */
export function PickList({
  items,
  selected,
  onToggle,
  searchLabel,
  empty,
}: {
  items: readonly PickItem[] | undefined;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  searchLabel: string;
  empty: string;
}) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const visible = (items ?? []).filter((i) => !term || i.label.toLowerCase().includes(term));
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute bottom-3 left-3 text-on-surface-variant"
          aria-hidden
        />
        <TextField
          label={searchLabel}
          type="search"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {items === undefined ? (
        <p className="text-body-md text-on-surface-variant">{messages.common.loading}</p>
      ) : visible.length === 0 ? (
        <p className="text-body-md text-on-surface-variant">{empty}</p>
      ) : (
        <ul className="flex max-h-72 flex-col divide-y divide-outline-variant overflow-y-auto rounded-card border border-outline-variant">
          {visible.map((item) => (
            <li key={item.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-low has-disabled:cursor-not-allowed has-disabled:opacity-60">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  aria-label={item.label}
                  checked={selected.has(item.id)}
                  disabled={item.disabled}
                  onChange={() => onToggle(item.id)}
                />
                <span className="flex-1 text-body-md text-on-surface">{item.label}</span>
                {item.hint}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function useAssign(onDone: () => void) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (licenseIds: string[], assetIds: string[]) => {
    setError(null);
    setBusy(true);
    try {
      const { created } = await apiPost<{ created: number }>('/v1/licenses/assign', {
        licenseIds,
        assetIds,
      });
      await queryClient.invalidateQueries({ queryKey: LICENSES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
      toast({ title: created > 0 ? t.assigned(created) : t.nothingNew, tone: 'success' });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.common.errorDescription);
    } finally {
      setBusy(false);
    }
  };
  return { run, error, busy, setError };
}

function toggle(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** H24: licenças escolhidas → ativos do mesmo cliente. */
export function AssignAssetsDialog({
  licenseIds,
  clientId,
  open,
  onOpenChange,
  onDone,
}: {
  licenseIds: readonly string[];
  clientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const assets = useQuery({
    queryKey: [...ASSETS_QUERY_KEY, 'pick', clientId],
    queryFn: () =>
      apiGet<AssetsPage>(`/v1/assets?clientId=${clientId}&pageSize=100&sort=name&dir=asc`),
    enabled: open && clientId !== '',
  });
  const reset = () => {
    setSelected(new Set());
    onOpenChange(false);
  };
  const assign = useAssign(() => {
    reset();
    onDone?.();
  });
  const close = () => {
    assign.setError(null);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title={t.assignTitle}
      description={t.assignDescription}
    >
      <div className="flex flex-col gap-4">
        <FormError message={assign.error} />
        <PickList
          items={assets.data?.items.map((a) => ({ id: a.id, label: `${a.code} ${a.name}` }))}
          selected={selected}
          onToggle={(id) => setSelected((s) => toggle(s, id))}
          searchLabel={t.assignSearch}
          empty={t.noAssets}
        />
        <footer className="flex items-center justify-between gap-2">
          <span className="text-body-sm text-on-surface-variant">
            {t.assetsSelected(selected.size)}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={close}>
              {messages.common.cancel}
            </Button>
            <Button
              disabled={selected.size === 0}
              loading={assign.busy}
              onClick={() => void assign.run([...licenseIds], [...selected])}
            >
              {t.assignConfirm}
            </Button>
          </div>
        </footer>
      </div>
    </FormDialog>
  );
}

/** H23: ativos escolhidos → licenças do mesmo cliente ("Vincular licenças"). */
export function AssignLicensesDialog({
  assetIds,
  clientId,
  open,
  onOpenChange,
  onDone,
}: {
  assetIds: readonly string[];
  clientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const licenses = useQuery({
    queryKey: [...LICENSES_QUERY_KEY, 'pick', clientId],
    queryFn: () => apiGet<LicensesPage>(`/v1/licenses?clientId=${clientId}&pageSize=100`),
    enabled: open && clientId !== '',
  });
  const reset = () => {
    setSelected(new Set());
    onOpenChange(false);
  };
  const assign = useAssign(() => {
    reset();
    onDone?.();
  });
  const close = () => {
    assign.setError(null);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title={t.linkTitle}
      description={t.linkDescription}
    >
      <div className="flex flex-col gap-4">
        <FormError message={assign.error} />
        <PickList
          items={licenses.data?.items.map((l) => ({
            id: l.id,
            label: l.name,
            hint: (
              <span className="flex items-center gap-2">
                <span className="text-body-sm whitespace-nowrap text-on-surface-variant tabular-nums">
                  {t.seats(l.available, l.quantity)}
                </span>
                <LicenseSituationBadge situation={l.situation} />
              </span>
            ),
          }))}
          selected={selected}
          onToggle={(id) => setSelected((s) => toggle(s, id))}
          searchLabel={t.linkSearch}
          empty={t.noLicenses}
        />
        <footer className="flex items-center justify-between gap-2">
          <span className="text-body-sm text-on-surface-variant">
            {t.linkSelected(selected.size)}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={close}>
              {messages.common.cancel}
            </Button>
            <Button
              disabled={selected.size === 0}
              loading={assign.busy}
              onClick={() => void assign.run([...selected], [...assetIds])}
            >
              {t.linkConfirm}
            </Button>
          </div>
        </footer>
      </div>
    </FormDialog>
  );
}
