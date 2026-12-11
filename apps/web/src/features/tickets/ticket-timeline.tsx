import { Lock, RefreshCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';
import { formatDateTime, type TicketChange, type TicketEvent, type TicketPriority } from './types';

const t = messages.tickets;

function changeValue(change: TicketChange, value: string | null): string {
  if (value === null) return t.empty;
  if (change.field === 'priority') return t.priority[value as TicketPriority] ?? value;
  return value;
}

/** Histórico do chamado: respostas, notas internas (só equipe) e mudanças de → para. */
export function TicketTimeline({
  events,
  viewerId,
  ownLabel,
  hideEmpty = false,
}: {
  events: readonly TicketEvent[];
  /** Mensagens de quem está vendo ficam destacadas à direita. */
  viewerId?: string;
  ownLabel?: string;
  /** No portal a descrição já aparece acima: sem aviso de histórico vazio. */
  hideEmpty?: boolean;
}) {
  if (events.length === 0) {
    if (hideEmpty) return null;
    return <p className="text-body-md text-on-surface-variant">{t.emptyHistory}</p>;
  }
  return (
    <ol className="flex flex-col gap-3" aria-label={t.history}>
      {events.map((event) => {
        const author = event.author?.name ?? t.system;
        const when = formatDateTime(event.createdAt);
        if (event.type === 'CHANGE') {
          return (
            <li
              key={event.id}
              className="flex items-start gap-2 text-body-sm text-on-surface-variant"
            >
              <RefreshCcw size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <strong className="font-medium text-on-surface">{author}</strong> {t.changed}{' '}
                {(event.changes ?? []).map((change, index) => (
                  <span key={change.field}>
                    {index > 0 && '; '}
                    {t.change[change.field]}: {changeValue(change, change.from)} →{' '}
                    {changeValue(change, change.to)}
                  </span>
                ))}{' '}
                · <time dateTime={event.createdAt}>{when}</time>
              </span>
            </li>
          );
        }
        const note = event.type === 'NOTE';
        const own = viewerId !== undefined && event.author?.id === viewerId;
        return (
          <li
            key={event.id}
            className={cn(
              'flex flex-col gap-1 rounded-card border p-3',
              note
                ? 'border-warning/40 bg-warning-container/40'
                : own
                  ? 'border-outline-variant bg-secondary-container/50 sm:ml-8'
                  : 'border-outline-variant bg-surface-lowest sm:mr-8 dark:bg-surface-low',
            )}
          >
            <div className="flex flex-wrap items-center gap-x-2 text-body-sm text-on-surface-variant">
              <strong className="font-medium text-on-surface">
                {own && ownLabel ? ownLabel : author}
              </strong>
              {note && (
                <span className="inline-flex items-center gap-1 text-label-sm text-on-warning-container">
                  <Lock size={12} aria-hidden />
                  {t.internalNote}
                </span>
              )}
              <time dateTime={event.createdAt}>{when}</time>
              {event.channel !== 'WEB' && <span>· {t.via[event.channel]}</span>}
            </div>
            <p className="whitespace-pre-wrap text-body-md text-on-surface">{event.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
