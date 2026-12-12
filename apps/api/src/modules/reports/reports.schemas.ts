import { z } from 'zod';
import { daysBetween, isoDate } from '../../common/validation/dates';

export const REPORT_MAX_DAYS = 366;

/** H30: filtros do relatório de chamados (datas de calendário no fuso de Brasília). */
export const ticketReportSchema = z
  .object({
    view: z.enum(['client', 'period', 'analyst']).default('client'),
    clientId: z.uuid('Cliente inválido.').optional(),
    assigneeId: z.uuid('Analista inválido.').optional(),
    from: isoDate,
    to: isoDate,
  })
  .superRefine((value, ctx) => {
    const days = daysBetween(value.from, value.to);
    if (days < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'A data final deve ser igual ou posterior à inicial.',
      });
    } else if (days >= REPORT_MAX_DAYS) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: `Escolha um período de até ${REPORT_MAX_DAYS} dias.`,
      });
    }
  });
export type TicketReportInput = z.infer<typeof ticketReportSchema>;
