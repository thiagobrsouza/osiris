'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

const t = messages.tickets;

export type ComposerKind = 'REPLY' | 'NOTE';

/** Caixa de resposta. Com `allowNote`, alterna entre resposta pública e nota interna (H15). */
export function TicketComposer({
  allowNote = false,
  label = t.composerLabel,
  submitLabel = t.send,
  onSubmit,
}: {
  allowNote?: boolean;
  label?: string;
  submitLabel?: string;
  onSubmit: (kind: ComposerKind, body: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<ComposerKind>('REPLY');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) {
      setError('Escreva a mensagem.');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await onSubmit(kind, body.trim());
      setBody('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.common.errorDescription);
    } finally {
      setSending(false);
    }
  };

  const note = kind === 'NOTE';
  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-3">
      {allowNote && (
        <div
          role="group"
          aria-label={t.composerLabel}
          className="flex gap-1 rounded-pill bg-surface-low p-1 self-start"
        >
          {(['REPLY', 'NOTE'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(option)}
              className={cn(
                'rounded-pill px-3 py-1 text-label-lg transition-colors',
                kind === option
                  ? 'bg-surface-lowest text-on-surface shadow-sm'
                  : 'text-on-surface-variant',
              )}
            >
              {option === 'REPLY' ? t.composerReply : t.composerNote}
            </button>
          ))}
        </div>
      )}
      <TextAreaField
        label={allowNote ? (note ? t.composerNote : t.composerReply) : label}
        hint={allowNote ? (note ? t.noteHint : t.replyHint) : undefined}
        rows={4}
        value={body}
        error={error}
        onChange={(e) => setBody(e.target.value)}
        className={cn(note && 'bg-warning-container/30')}
      />
      <Button type="submit" loading={sending} className="self-end">
        {note ? t.sendNote : submitLabel}
      </Button>
    </form>
  );
}
