'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Markdown } from '@/components/ui/markdown';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { FilterTabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-card';
import { applyApiError } from '@/features/auth/form-errors';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';
import { KB_QUERY_KEY, type ArticlesPage, type ArticleView } from './types';

const t = messages.kb;

const splitTags = (value: string) => [
  ...new Set(
    value
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
  ),
];

const schema = z.object({
  title: z.string().trim().min(3, 'Informe o título.').max(200, 'Use até 200 caracteres.'),
  category: z.string().trim().min(2, 'Informe a categoria.').max(80, 'Use até 80 caracteres.'),
  tags: z
    .string()
    .refine((v) => splitTags(v).length <= 10, 'Use até 10 tags.')
    .refine(
      (v) => splitTags(v).every((tag) => tag.length <= 30),
      'Cada tag pode ter até 30 caracteres.',
    ),
  contentMd: z
    .string()
    .trim()
    .min(10, 'Escreva o conteúdo do artigo.')
    .max(100_000, 'Use até 100.000 caracteres.'),
});
type FormInput = z.infer<typeof schema>;

function Editor({ article }: { article: ArticleView | null }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [error, setError] = useState<string | null>(null);
  const categories = useQuery({
    queryKey: [...KB_QUERY_KEY, 'categories'],
    queryFn: () => apiGet<ArticlesPage>('/v1/kb?pageSize=1'),
    select: (page) => page.categories.map((c) => c.name),
  });
  const form = useForm<FormInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: article?.title ?? '',
      category: article?.category ?? '',
      tags: article?.tags.join(', ') ?? '',
      contentMd: article?.contentMd ?? '',
    },
  });
  const errors = form.formState.errors;
  const content = useWatch({ control: form.control, name: 'contentMd' });

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body = { ...values, tags: splitTags(values.tags) };
    try {
      const saved = article
        ? await apiPatch<ArticleView>(`/v1/kb/${article.id}`, body)
        : await apiPost<ArticleView>('/v1/kb', body);
      await queryClient.invalidateQueries({ queryKey: KB_QUERY_KEY });
      toast({ title: article ? t.saved : t.published, tone: 'success' });
      router.push(`/kb/${saved.id}`);
    } catch (err) {
      setError(applyApiError(err, form.setError, ['title', 'category', 'tags', 'contentMd']));
      setTab('write');
    }
  });

  return (
    <>
      <Link
        href={article ? `/kb/${article.id}` : '/kb'}
        className="flex w-fit items-center gap-1 text-label-lg text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t.back}
      </Link>
      <PageHeader title={article ? t.editTitle : t.newTitle} />
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormError message={error} />
          <TextField
            label={t.fieldTitle}
            required
            error={errors.title?.message}
            {...form.register('title')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t.fieldCategory}
              required
              list="kb-categories"
              hint={t.categoryHint}
              error={errors.category?.message}
              {...form.register('category')}
            />
            <datalist id="kb-categories">
              {(categories.data ?? []).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <TextField
              label={t.fieldTags}
              hint={t.tagsHint}
              error={errors.tags?.message}
              {...form.register('tags')}
            />
          </div>
          <FilterTabs
            label={t.fieldContent}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'write', label: t.write },
              { value: 'preview', label: t.preview },
            ]}
          />
          {tab === 'write' ? (
            <TextAreaField
              label={t.fieldContent}
              required
              rows={16}
              className="font-mono text-mono-sm"
              hint={t.contentHint}
              error={errors.contentMd?.message}
              {...form.register('contentMd')}
            />
          ) : (
            <section
              aria-label={t.preview}
              className="min-h-40 rounded-control border border-outline-variant p-4"
            >
              {content.trim() ? (
                <Markdown>{content}</Markdown>
              ) : (
                <p className="text-body-md text-on-surface-variant">{t.previewEmpty}</p>
              )}
            </section>
          )}
          <footer className="flex justify-end gap-2">
            <Link
              href={article ? `/kb/${article.id}` : '/kb'}
              className={buttonClasses('secondary')}
            >
              {t.cancel}
            </Link>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {article ? t.save : t.publish}
            </Button>
          </footer>
        </form>
      </Card>
    </>
  );
}

/** H26: novo artigo ou edição (com prévia do Markdown já sanitizado). */
export function ArticleEditor({ id }: { id?: string }) {
  const query = useQuery({
    queryKey: [...KB_QUERY_KEY, 'detail', id],
    queryFn: () => apiGet<ArticleView>(`/v1/kb/${id}`),
    enabled: !!id,
  });
  if (!id) return <Editor article={null} />;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!query.data) return <LoadingState />;
  return <Editor article={query.data} />;
}
