import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { messages } from '@/messages/pt-BR';
import { Button } from './button';

export function LoadingState({ label = messages.common.loading }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 p-8 text-on-surface-variant"
    >
      <Loader2 size={18} className="animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export interface EmptyStateProps {
  title?: string;
  /** Orientação do que fazer (obrigatória em toda tela: spec 03). */
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  title = messages.common.emptyTitle,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-pill bg-surface-container text-on-surface-variant">
        <Inbox size={22} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-headline text-title-md text-on-surface">{title}</p>
        <p className="max-w-md text-body-md text-on-surface-variant">{description}</p>
      </div>
      {action}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = messages.common.errorTitle,
  description = messages.common.errorDescription,
  onRetry,
}: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-pill bg-danger-container text-on-danger-container">
        <AlertTriangle size={22} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-headline text-title-md text-on-surface">{title}</p>
        <p className="max-w-md text-body-md text-on-surface-variant">{description}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {messages.common.retry}
        </Button>
      )}
    </div>
  );
}
