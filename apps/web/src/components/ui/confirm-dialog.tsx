'use client';

import { AlertDialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { messages } from '@/messages/pt-BR';
import { Button } from './button';

export interface ConfirmDialogProps {
  /** Elemento que abre o diálogo (ex.: botão "Excluir"). */
  trigger: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  /** Exige digitar este texto antes de confirmar (ações irreversíveis, ex.: anonimização LGPD). */
  confirmationText?: string;
  onConfirm: () => Promise<void> | void;
}

/** Modal de confirmação acessível (foco preso, Esc fecha, título e descrição anunciados). */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  confirmationText,
  onConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const blocked = confirmationText !== undefined && typed.trim() !== confirmationText;

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (!next) setTyped('');
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
      setTyped('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-card border border-outline-variant bg-surface-lowest p-6 shadow-float dark:bg-surface-low">
          <AlertDialog.Title className="font-headline text-headline-md text-on-surface">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="text-body-md text-on-surface-variant">
            {description}
          </AlertDialog.Description>
          {confirmationText !== undefined && (
            <label className="flex flex-col gap-1.5 text-label-lg text-on-surface">
              {messages.confirmDialog.typeToConfirm(confirmationText)}
              <input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                className="h-10 rounded-control border border-outline-variant bg-surface-lowest px-3 text-body-md"
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {messages.common.cancel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={tone === 'danger' ? 'danger' : 'primary'}
              loading={busy}
              disabled={blocked}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
