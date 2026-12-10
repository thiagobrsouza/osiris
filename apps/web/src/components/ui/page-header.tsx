import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

/** Título da página com descrição e ações (padrão das telas de docs/design). */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-balance text-on-surface">{title}</h1>
        {description && (
          <p className="text-body-md text-pretty text-on-surface-variant">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </section>
  );
}
