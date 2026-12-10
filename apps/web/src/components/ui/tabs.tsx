'use client';

import { cn } from '@/lib/cn';

export interface TabOption<V extends string> {
  value: V;
  label: string;
  count?: number;
}

/** Abas simples de filtro (role="tablist"), com contagem opcional. */
export function FilterTabs<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly TabOption<V>[];
  onChange: (value: V) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex gap-1 rounded-control bg-surface-low p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-sm px-3 py-1.5 text-label-lg transition-colors',
              selected
                ? 'bg-surface-lowest text-on-surface shadow-sm dark:bg-surface-container'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="text-on-surface-variant"> ({option.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
