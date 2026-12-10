import { ChevronLeft, ChevronRight } from 'lucide-react';
import { messages } from '@/messages/pt-BR';
import { IconButton } from './icon-button';

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function pageRange(page: number, pageSize: number, total: number) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  return { pages, current, from, to };
}

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const { pages, current, from, to } = pageRange(page, pageSize, total);
  const t = messages.pagination;
  return (
    <nav aria-label={t.label} className="flex items-center justify-between gap-4 text-body-md">
      <p className="text-on-surface-variant tabular-nums">{t.range(from, to, total)}</p>
      <div className="flex items-center gap-2">
        <IconButton
          label={t.previous}
          variant="outline"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
        >
          <ChevronLeft size={18} aria-hidden />
        </IconButton>
        <span className="text-on-surface tabular-nums" aria-current="page">
          {t.page(current, pages)}
        </span>
        <IconButton
          label={t.next}
          variant="outline"
          disabled={current >= pages}
          onClick={() => onPageChange(current + 1)}
        >
          <ChevronRight size={18} aria-hidden />
        </IconButton>
      </div>
    </nav>
  );
}
