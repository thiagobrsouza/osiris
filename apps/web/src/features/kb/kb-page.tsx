'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buttonClasses } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';
import { formatDay, KB_QUERY_KEY, type ArticlesPage } from './types';

const t = messages.kb;
const PAGE_SIZE = 20;

export function TagList({ tags, onPick }: { tags: string[]; onPick?: (tag: string) => void }) {
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t.fieldTags}>
      {tags.map((tag) => (
        <li key={tag}>
          {onPick ? (
            <button
              type="button"
              onClick={() => onPick(tag)}
              className="rounded-pill bg-surface-container px-2 py-0.5 text-label-md text-on-surface-variant hover:text-on-surface"
            >
              #{tag}
            </button>
          ) : (
            <span className="rounded-pill bg-surface-container px-2 py-0.5 text-label-md text-on-surface-variant">
              #{tag}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** H26: busca e lista de artigos (uso interno). */
export function KbPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const next = search.trim();
    if (next === debounced) return;
    const timer = setTimeout(() => {
      setDebounced(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debounced]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (debounced) params.set('search', debounced);
  if (category) params.set('category', category);
  if (tag) params.set('tag', tag);
  const query = useQuery({
    queryKey: [...KB_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<ArticlesPage>(`/v1/kb?${params.toString()}`),
    placeholderData: keepPreviousData,
  });
  const filtered = Boolean(debounced || category || tag);
  const pick = (set: (v: string) => void, value: string) => {
    set(value);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Link href="/kb/new" className={buttonClasses()}>
            <Plus size={16} aria-hidden />
            {t.new}
          </Link>
        }
      />
      <div className="relative max-w-2xl">
        <Search
          size={16}
          className="pointer-events-none absolute bottom-3 left-3 text-on-surface-variant"
          aria-hidden
        />
        <TextField
          label={t.search}
          type="search"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {query.data && query.data.categories.length > 0 && (
        <nav aria-label={t.categoriesLabel} className="flex flex-wrap gap-2">
          {[{ name: '', count: undefined as number | undefined }, ...query.data.categories].map(
            (c) => {
              const active = category === c.name;
              return (
                <button
                  key={c.name || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pick(setCategory, c.name)}
                  className={cn(
                    'rounded-pill border px-3 py-1 text-label-lg transition-colors',
                    active
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline-variant text-on-surface-variant hover:text-on-surface',
                  )}
                >
                  {c.name || t.allCategories}
                  {c.count !== undefined && (
                    <>
                      {' '}
                      <span className="tabular-nums">{c.count}</span>
                    </>
                  )}
                </button>
              );
            },
          )}
          {tag && (
            <button
              type="button"
              onClick={() => pick(setTag, '')}
              className="rounded-pill border border-primary px-3 py-1 text-label-lg text-primary"
            >
              #{tag} ✕
            </button>
          )}
        </nav>
      )}
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <LoadingState />
      ) : query.data.items.length === 0 ? (
        filtered ? (
          <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
        ) : (
          <EmptyState title={t.noArticlesTitle} description={t.noArticlesDescription} />
        )
      ) : (
        <>
          <p className="text-body-sm text-on-surface-variant">{t.count(query.data.total)}</p>
          <ul className="flex flex-col gap-3">
            {query.data.items.map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-2 rounded-card border border-outline-variant bg-surface-lowest p-4 dark:bg-surface-low"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-pill bg-secondary-container px-2 py-0.5 text-label-md text-on-secondary-container">
                    {a.category}
                  </span>
                  <span className="text-body-sm text-on-surface-variant">
                    {t.byline(a.author?.name ?? t.unknownAuthor, formatDay(a.updatedAt))}
                  </span>
                </div>
                <Link
                  href={`/kb/${a.id}`}
                  className="font-headline text-title-md text-on-surface hover:text-primary hover:underline"
                >
                  {a.title}
                </Link>
                <p className="line-clamp-2 text-body-md text-on-surface-variant">{a.excerpt}</p>
                <TagList tags={a.tags} onPick={(value) => pick(setTag, value)} />
              </li>
            ))}
          </ul>
          {query.data.total > PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={query.data.total}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </>
  );
}
