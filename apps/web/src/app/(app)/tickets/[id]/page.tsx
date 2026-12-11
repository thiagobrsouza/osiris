import { TicketDetailPage } from '@/features/tickets/ticket-detail';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.tickets.detailTitle} · ${messages.app.name}` };

export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketDetailPage id={id} />;
}
