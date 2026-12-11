import { ArticleEditor } from '@/features/kb/article-editor';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.kb.editTitle} · ${messages.app.name}` };

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArticleEditor id={id} />;
}
