'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Markdown } from '@/components/ui/markdown';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiDelete, apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { TagList } from './kb-page';
import { formatDay, KB_QUERY_KEY, type ArticleView as Article } from './types';

const t = messages.kb;

/** H26: artigo com o conteúdo Markdown exibido sanitizado. */
export function ArticleView({ id }: { id: string }) {
  const me = useMe();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...KB_QUERY_KEY, 'detail', id],
    queryFn: () => apiGet<Article>(`/v1/kb/${id}`),
  });
  const canDelete = me.data?.permissions.includes('kb:delete') ?? false;

  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return notFound ? (
      <ErrorState title={messages.common.errorTitle} description={query.error.message} />
    ) : (
      <ErrorState onRetry={() => void query.refetch()} />
    );
  }
  const article = query.data;

  const remove = async () => {
    try {
      await apiDelete(`/v1/kb/${id}`);
      await queryClient.invalidateQueries({ queryKey: KB_QUERY_KEY });
      toast({ title: t.deleted, tone: 'success' });
      router.push('/kb');
    } catch (err) {
      toast({
        title: err instanceof ApiError ? err.message : messages.common.errorDescription,
        tone: 'danger',
      });
    }
  };

  return (
    <>
      <Link
        href="/kb"
        className="flex w-fit items-center gap-1 text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.back}
      </Link>
      <header className="flex flex-col gap-3">
        <span className="w-fit rounded-pill bg-secondary-container px-2 py-0.5 text-label-md text-on-secondary-container">
          {article.category}
        </span>
        <h1 className="font-headline text-headline-lg text-balance text-on-surface">
          {article.title}
        </h1>
        <div className="flex flex-col gap-0.5 text-body-sm text-on-surface-variant">
          <span>
            {t.createdBy(article.author?.name ?? t.unknownAuthor, formatDay(article.createdAt))}
          </span>
          {article.updatedAt !== article.createdAt && (
            <span>
              {t.updatedBy(
                article.updatedBy?.name ?? t.unknownAuthor,
                formatDay(article.updatedAt),
              )}
            </span>
          )}
        </div>
        <TagList tags={article.tags} />
        <div className="flex flex-wrap gap-2">
          <Link href={`/kb/${id}/edit`} className={buttonClasses('secondary')}>
            <Pencil size={16} aria-hidden />
            {t.edit}
          </Link>
          {canDelete && (
            <ConfirmDialog
              trigger={
                <Button variant="danger" icon={<Trash2 size={16} aria-hidden />}>
                  {t.delete}
                </Button>
              }
              title={t.deleteTitle(article.title)}
              description={t.deleteDescription}
              confirmLabel={t.delete}
              onConfirm={remove}
            />
          )}
        </div>
      </header>
      <Card>
        <article>
          <Markdown>{article.contentMd}</Markdown>
        </article>
      </Card>
    </>
  );
}
