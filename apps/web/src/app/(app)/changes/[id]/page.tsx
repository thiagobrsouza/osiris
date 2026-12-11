import { ChangeDetail } from '@/features/changes/change-detail';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.nav.changes} · ${messages.app.name}` };

export default async function ChangePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChangeDetail id={id} />;
}
