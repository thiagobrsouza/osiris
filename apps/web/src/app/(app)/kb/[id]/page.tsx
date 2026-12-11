import { ArticleView } from '@/features/kb/article-view';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.kb.title} · ${messages.app.name}` };

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArticleView id={id} />;
}
