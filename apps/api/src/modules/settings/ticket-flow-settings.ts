import { z } from 'zod';
import type { TicketStatusCategory } from '../../generated/prisma/client';

export const TICKET_FLOW_SETTING_KEY = 'ticketFlow';

const days = (value: number) =>
  z
    .number({ error: 'Informe um número inteiro de dias.' })
    .int('Use um número inteiro de dias.')
    .min(1, 'Use pelo menos 1 dia.')
    .max(90, 'Use no máximo 90 dias.')
    .default(value);
const statusId = z.uuid('Status inválido.').nullable().default(null);

/**
 * Fluxo de chamados (ADR-029, H17/H18). Dias contados desde a última interação; status nulo
 * usa o padrão da categoria. Reabertura pelo requisitante em até `reopenDays`.
 */
export const ticketFlowSettingsSchema = z.object({
  reopenDays: days(7),
  firstTransition: z.object({ days: days(1), statusId }).prefault({}),
  noResponse: z.object({ days: days(2), statusId }).prefault({}),
  autoClose: z
    .object({ days: days(7), statusId, notifyRequester: z.boolean().default(true) })
    .prefault({}),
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
