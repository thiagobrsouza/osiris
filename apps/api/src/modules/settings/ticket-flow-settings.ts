import { z } from 'zod';
import type { TicketStatusCategory } from '../../generated/prisma/client';

export const TICKET_FLOW_SETTING_KEY = 'ticketFlow';

/**
 * Fluxo de chamados (ADR-029). Nesta fase só o prazo de reabertura (H12);
 * as etapas automáticas por inatividade entram na Fase 6.
 */
export const ticketFlowSettingsSchema = z.object({
  reopenDays: z.number().int().min(0).max(90).default(7),
});

export type TicketFlowSettings = z.infer<typeof ticketFlowSettingsSchema>;

export const DEFAULT_TICKET_FLOW: TicketFlowSettings = ticketFlowSettingsSchema.parse({});

export function parseTicketFlowSettings(value: unknown): TicketFlowSettings {
  const result = ticketFlowSettingsSchema.safeParse(value ?? {});
  return result.success ? result.data : DEFAULT_TICKET_FLOW;
}

export interface DefaultTicketStatus {
  name: string;
  color: string;
  category: TicketStatusCategory;
  system?: boolean;
}

/**
 * Status padrão (ADR-029), na ordem de exibição. Em cada categoria, o primeiro ativo é o usado
 * pelas ações automáticas (ex.: "Fechado" quando o requisitante fecha).
 */
export const DEFAULT_TICKET_STATUSES: readonly DefaultTicketStatus[] = [
  { name: 'Aberto', color: '#0369A1', category: 'OPEN', system: true },
  { name: 'Em atendimento', color: '#0F766E', category: 'IN_PROGRESS' },
  { name: 'Aguardando retorno', color: '#B45309', category: 'WAITING_REQUESTER' },
  { name: 'Resolvido', color: '#466460', category: 'RESOLVED' },
  { name: 'Fechado', color: '#3E4947', category: 'CLOSED' },
  { name: 'Encerrado sem resposta', color: '#6E7977', category: 'CLOSED' },
];
