import { ChangesPageView } from '@/features/changes/changes-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.nav.changes} · ${messages.app.name}` };

export default function ChangesPage() {
  return <ChangesPageView />;
}
