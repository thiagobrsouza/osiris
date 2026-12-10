import { ClientsPage } from '@/features/clients/clients-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.clients.title} · ${messages.app.name}` };

export default function Clients() {
  return <ClientsPage />;
}
