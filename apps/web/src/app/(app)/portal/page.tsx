import { MyTickets } from '@/features/portal/my-tickets';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.portal.myTickets} · ${messages.app.name}` };

export default function PortalPage() {
  return <MyTickets />;
}
