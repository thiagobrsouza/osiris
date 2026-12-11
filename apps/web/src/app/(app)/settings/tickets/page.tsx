import { TicketSettingsPage } from '@/features/ticket-settings/ticket-settings-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.ticketSettings.title} · ${messages.app.name}` };

export default function SettingsTickets() {
  return <TicketSettingsPage />;
}
