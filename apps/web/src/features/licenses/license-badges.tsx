import { StatusBadge, type BadgeTone } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';
import type { LicenseSituation } from './types';

const TONE: Record<LicenseSituation, BadgeTone> = {
  available: 'success',
  expiring: 'warning',
  exhausted: 'info',
  expired: 'danger',
  archived: 'neutral',
};

export function LicenseSituationBadge({ situation }: { situation: LicenseSituation }) {
  return <StatusBadge tone={TONE[situation]}>{messages.licenses.situation[situation]}</StatusBadge>;
}
