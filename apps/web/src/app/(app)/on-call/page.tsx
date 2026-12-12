import { OnCallPage } from '@/features/on-call/on-call-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.onCall.title} · ${messages.app.name}` };

export default function OnCall() {
  return <OnCallPage />;
}
