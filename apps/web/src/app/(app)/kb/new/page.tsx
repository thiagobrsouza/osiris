import { ArticleEditor } from '@/features/kb/article-editor';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.kb.newTitle} · ${messages.app.name}` };

export default function NewArticlePage() {
  return <ArticleEditor />;
}
