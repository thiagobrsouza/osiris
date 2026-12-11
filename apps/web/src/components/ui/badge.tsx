import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-container text-on-surface',
  primary: 'bg-secondary-container text-on-secondary-container',
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  danger: 'bg-danger-container text-on-danger-container',
  info: 'bg-info-container text-on-info-container',
};

export const BADGE_DOTS: Record<BadgeTone, string> = {
  neutral: 'bg-outline',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

/** Selo de status: sempre com texto (cor nunca é a única informação). */
export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-label-sm whitespace-nowrap',
        TONES[tone],
      )}
    >
      <span className={cn('size-1.5 rounded-pill', BADGE_DOTS[tone])} aria-hidden />
      {children}
    </span>
  );
}

/** Contador numérico (ex.: itens na barra lateral). */
export function CountBadge({ value, label }: { value: number; label: string }) {
  return (
    <span
      aria-label={label}
      className="inline-flex h-6 min-w-6 items-center justify-center rounded-pill bg-surface-container px-2 text-label-sm tabular-nums text-on-surface"
    >
      {value}
    </span>
  );
}
