import { StatusBadge, type BadgeTone } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';
import type { AssetSituation, AssetStatus } from './types';

const t = messages.assets;
const SITUATION_TONE: Record<AssetSituation, BadgeTone> = {
  valid: 'success',
  expiring: 'warning',
  expired: 'danger',
  archived: 'neutral',
};

export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return (
    <StatusBadge tone={status === 'IN_OPERATION' ? 'success' : 'warning'}>
      {t.status[status]}
    </StatusBadge>
  );
}

export function SituationBadge({ situation }: { situation: AssetSituation }) {
  return <StatusBadge tone={SITUATION_TONE[situation]}>{t.situation[situation]}</StatusBadge>;
}
