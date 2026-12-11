import { StatusBadge } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';
import { RISK_TONE, STATUS_TONE, type ChangeRisk, type ChangeStatus } from './types';

const t = messages.changes;

export function RiskBadge({ risk }: { risk: ChangeRisk }) {
  return <StatusBadge tone={RISK_TONE[risk]}>{t.risk[risk]}</StatusBadge>;
}

export function ChangeStatusBadge({ status }: { status: ChangeStatus }) {
  return <StatusBadge tone={STATUS_TONE[status]}>{t.status[status]}</StatusBadge>;
}
