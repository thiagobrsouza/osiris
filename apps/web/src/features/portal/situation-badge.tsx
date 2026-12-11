import { StatusBadge } from '@/components/ui/badge';
import { CATEGORY_TONE, type TicketCategory } from '@/features/tickets/types';
import { messages } from '@/messages/pt-BR';

/** Para o requisitante a situação segue a categoria ("Aguardando você"), não o nome interno. */
export function SituationBadge({ category }: { category: TicketCategory }) {
  return (
    <StatusBadge tone={CATEGORY_TONE[category]}>{messages.portal.situation[category]}</StatusBadge>
  );
}
