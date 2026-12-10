import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        'flex flex-col gap-4 rounded-card border border-outline-variant bg-surface-lowest p-6 dark:bg-surface-low',
        className,
      )}
      {...props}
    />
  );
}

export interface CardHeaderProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}

export function CardHeader({ title, description, icon, actions }: CardHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-2">
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-title-md text-on-surface">{title}</h2>
        {description && <p className="text-body-sm text-on-surface-variant">{description}</p>}
      </div>
      {icon && (
        <span className="inline-flex size-9 items-center justify-center rounded-control bg-secondary-container text-on-secondary-container">
          {icon}
        </span>
      )}
      {actions}
    </header>
  );
}
