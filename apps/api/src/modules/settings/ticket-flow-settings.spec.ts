import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TICKET_FLOW,
  parseTicketFlowSettings,
  ticketFlowSettingsSchema,
} from './ticket-flow-settings';

describe('H18: configuração do fluxo de chamados', () => {
  it('padrão da spec: 1, 2 e 7 dias, aviso ao encerrar, reabertura em 7 dias', () => {
    expect(DEFAULT_TICKET_FLOW).toEqual({
      reopenDays: 7,
      firstTransition: { days: 1, statusId: null },
      noResponse: { days: 2, statusId: null },
      autoClose: { days: 7, statusId: null, notifyRequester: true },
    });
  });

  it('valor antigo (só reabertura) completa as etapas com o padrão', () => {
    expect(parseTicketFlowSettings({ reopenDays: 5 })).toMatchObject({
      reopenDays: 5,
      autoClose: { days: 7 },
    });
  });

  it('recusa dias zero, negativos ou não inteiros', () => {
    for (const days of [0, -1, 1.5]) {
      expect(ticketFlowSettingsSchema.safeParse({ noResponse: { days } }).success).toBe(false);
    }
  });
});
