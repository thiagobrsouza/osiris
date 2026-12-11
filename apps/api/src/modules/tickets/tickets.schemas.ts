import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';
import { ticketBody, ticketCategory, ticketSubject } from './portal-tickets.schemas';

const priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const id = z.uuid('Identificador inválido.');

/** H14: filtros da fila. */
export const listTicketsSchema = paginationSchema.extend({
  statusId: id.optional(),
  category: ticketCategory.optional(),
  priority: priority.optional(),
  clientId: id.optional(),
  assigneeId: id.optional(),
  /** "Atribuídos a mim" ou "sem responsável". */
  assigned: z.enum(['me', 'none']).optional(),
  search: z.string().trim().max(200).optional(),
  sort: z
    .enum(['number', 'subject', 'priority', 'createdAt', 'lastActivityAt'])
    .default('lastActivityAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export type ListTicketsInput = z.infer<typeof listTicketsSchema>;

/** H14: em nome de um requisitante; ativo vinculado opcional, do mesmo cliente (ADR-031). */
export const createTicketSchema = z
  .object({
    clientId: id,
    requesterId: id,
    subject: ticketSubject,
    description: z.string().trim().min(1, 'Descreva o problema.').max(20_000),
    priority: priority.default('MEDIUM'),
    assigneeId: id.nullable().optional(),
    assetId: id.nullable().optional(),
  })
  .strict();
export type CreateTicketInput = z.infer<typeof createTicketSchema>;

/** H15: `version` é a que o analista carregou; se outro salvou antes, 409. */
export const updateTicketSchema = z
  .object({
    version: z.number().int().min(1),
    subject: ticketSubject.optional(),
    priority: priority.optional(),
    statusId: id.optional(),
    clientId: id.optional(),
    requesterId: id.optional(),
    assigneeId: id.nullable().optional(),
    assetId: id.nullable().optional(),
  })
  .strict();
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;

/** Resposta pública (vai ao requisitante) ou nota interna. */
export const ticketEventSchema = z
  .object({ type: z.enum(['REPLY', 'NOTE']), body: ticketBody })
  .strict();
export type TicketEventInput = z.infer<typeof ticketEventSchema>;

export const assigneeOptionsSchema = z.object({ clientId: id });
export type AssigneeOptionsInput = z.infer<typeof assigneeOptionsSchema>;
