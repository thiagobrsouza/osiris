import { PortalTicketDetail } from '@/features/portal/portal-ticket-detail';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.tickets.detailTitle} · ${messages.app.name}` };

export default async function PortalTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalTicketDetail id={id} />;
}
