import { KbPage } from '@/features/kb/kb-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.kb.title} · ${messages.app.name}` };

export default function KnowledgeBasePage() {
  return <KbPage />;
}
