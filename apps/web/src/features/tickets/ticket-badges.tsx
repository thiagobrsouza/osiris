import { StatusBadge } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';
import { CATEGORY_TONE, PRIORITY_TONE, type TicketPriority, type TicketStatusView } from './types';

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <StatusBadge tone={PRIORITY_TONE[priority]}>{messages.tickets.priority[priority]}</StatusBadge>
  );
}

/** Cor pela categoria (os nomes são configuráveis; o texto sempre aparece). */
export function TicketStatusBadge({
  status,
}: {
  status: Pick<TicketStatusView, 'name' | 'category'>;
}) {
  return <StatusBadge tone={CATEGORY_TONE[status.category]}>{status.name}</StatusBadge>;
}
