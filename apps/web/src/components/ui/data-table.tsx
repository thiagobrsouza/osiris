import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { EmptyState, ErrorState, LoadingState, type EmptyStateProps } from './states';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export interface DataTableProps<T> {
  /** Descrição da tabela para leitores de tela. */
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[] | undefined;
  getRowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty: EmptyStateProps;
  onRowClick?: (row: T) => void;
}

/** Tabela com os estados obrigatórios: carregando, vazio (com orientação), erro (com nova tentativa). */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  loading = false,
  error,
  onRetry,
  empty,
  onRowClick,
}: DataTableProps<T>) {
  const wrapper =
    'rounded-card border border-outline-variant bg-surface-lowest dark:bg-surface-low';

  if (error) {
    return (
      <div className={wrapper}>
        <ErrorState description={error} onRetry={onRetry} />
      </div>
    );
  }
  if (loading || rows === undefined) {
    return (
      <div className={wrapper}>
        <LoadingState />
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className={wrapper}>
        <EmptyState {...empty} />
      </div>
    );
  }

  return (
    <div className={cn(wrapper, 'overflow-x-auto')}>
      <table className="w-full border-collapse text-body-md">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-low text-left text-label-sm text-on-surface-variant uppercase">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn('px-4 py-3 font-semibold', column.align === 'right' && 'text-right')}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={getRowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'border-t border-outline-variant',
                onRowClick && 'cursor-pointer hover:bg-surface-low',
              )}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'px-4 py-3 align-middle',
                    column.align === 'right' && 'text-right tabular-nums',
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
