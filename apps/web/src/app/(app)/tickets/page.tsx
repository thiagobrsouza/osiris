import { TicketsQueue } from '@/features/tickets/tickets-queue';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.nav.tickets} · ${messages.app.name}` };

export default function Tickets() {
  return <TicketsQueue />;
}
