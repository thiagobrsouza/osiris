import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';

export const ticketSubject = z
  .string()
  .trim()
  .min(1, 'Informe o assunto.')
  .max(200, 'Use até 200 caracteres.');
export const ticketBody = z.string().trim().min(1, 'Escreva a mensagem.').max(20_000);

/** H09: "Crítica" só o analista define. */
export const portalCreateTicketSchema = z
  .object({
    subject: ticketSubject,
    description: z.string().trim().min(1, 'Descreva o problema.').max(20_000),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  })
  .strict();
export type PortalCreateTicketInput = z.infer<typeof portalCreateTicketSchema>;

export const ticketCategory = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'WAITING_REQUESTER',
  'RESOLVED',
  'CLOSED',
]);

export const portalListTicketsSchema = paginationSchema.extend({
  category: ticketCategory.optional(),
  search: z.string().trim().max(200).optional(),
});
export type PortalListTicketsInput = z.infer<typeof portalListTicketsSchema>;

export const replySchema = z.object({ body: ticketBody }).strict();
export type ReplyInput = z.infer<typeof replySchema>;

export const reopenSchema = z
  .object({ reason: z.string().trim().min(1, 'Informe o motivo da reabertura.').max(2000) })
  .strict();
export type ReopenInput = z.infer<typeof reopenSchema>;
