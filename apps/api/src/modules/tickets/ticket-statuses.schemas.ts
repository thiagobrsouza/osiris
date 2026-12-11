import { z } from 'zod';

const name = z.string().trim().min(2, 'Informe o nome.').max(40, 'Use até 40 caracteres.');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB.');

/** "Aberto" é o único status inicial: novos status não podem ser da categoria OPEN. */
export const createTicketStatusSchema = z
  .object({
    name,
    color,
    category: z.enum(['IN_PROGRESS', 'WAITING_REQUESTER', 'RESOLVED', 'CLOSED']),
  })
  .strict();
export type CreateTicketStatusInput = z.infer<typeof createTicketStatusSchema>;

export const updateTicketStatusSchema = z
  .object({
    name: name.optional(),
    color: color.optional(),
    category: z.enum(['IN_PROGRESS', 'WAITING_REQUESTER', 'RESOLVED', 'CLOSED']).optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(1).max(999).optional(),
  })
  .strict();
export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>;
