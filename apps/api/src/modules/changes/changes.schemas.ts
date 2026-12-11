import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';

export const CHANGE_RISKS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export const CHANGE_STATUSES = [
  'PLANNED',
  'AWAITING_APPROVAL',
  'APPROVED',
  'EXECUTED',
  'CANCELED',
] as const;

const dateTime = z.iso.datetime({ offset: true, error: 'Informe data e hora.' });
const endsAfterStart = (v: { startsAt?: string; endsAt?: string }) =>
  !v.startsAt || !v.endsAt || Date.parse(v.endsAt) > Date.parse(v.startsAt);
const endsIssue = { path: ['endsAt'], message: 'O fim precisa ser depois do início.' };

const fields = {
  title: z
    .string()
    .trim()
    .min(3, 'Informe o título da mudança.')
    .max(200, 'Use até 200 caracteres.'),
  ownerId: z.uuid('Escolha o analista responsável.'),
  startsAt: dateTime,
  endsAt: dateTime,
  risk: z.enum(CHANGE_RISKS, { error: 'Escolha o nível de risco.' }),
  description: z
    .string()
    .trim()
    .min(10, 'Descreva a mudança e o plano de retorno.')
    .max(20_000, 'Use até 20.000 caracteres.'),
};

export const createChangeSchema = z
  .object({
    ...fields,
    clientId: z.uuid('Escolha o cliente.'),
    approverId: z.uuid().nullable().optional(),
    ticketIds: z.array(z.uuid()).max(50, 'Relacione até 50 chamados.').optional(),
  })
  .strict()
  .refine(endsAfterStart, endsIssue);
export type CreateChangeInput = z.infer<typeof createChangeSchema>;

export const updateChangeSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine(endsAfterStart, endsIssue);
export type UpdateChangeInput = z.infer<typeof updateChangeSchema>;

export const listChangesSchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(CHANGE_STATUSES).optional(),
  risk: z.enum(CHANGE_RISKS).optional(),
  clientId: z.uuid().optional(),
  dir: z.enum(['asc', 'desc']).default('desc'),
});
export type ListChangesInput = z.infer<typeof listChangesSchema>;

export const requestApprovalSchema = z
  .object({ approverId: z.uuid('Escolha o requisitante que aprova.') })
  .strict();

const note = z.string().trim().max(2000, 'Use até 2.000 caracteres.').optional();

export const noteSchema = z.object({ note }).strict();
export type NoteInput = z.infer<typeof noteSchema>;

export const decisionSchema = z
  .object({ decision: z.enum(['approve', 'reject']), reason: note })
  .strict()
  .refine((v) => v.decision === 'approve' || !!v.reason, {
    path: ['reason'],
    message: 'Informe o motivo da recusa.',
  });
export type DecisionInput = z.infer<typeof decisionSchema>;

export const tokenSchema = z.object({ token: z.string().min(20).max(200) }).strict();
export const tokenDecisionSchema = z
  .object({
    token: z.string().min(20).max(200),
    decision: z.enum(['approve', 'reject']),
    reason: note,
  })
  .strict()
  .refine((v) => v.decision === 'approve' || !!v.reason, {
    path: ['reason'],
    message: 'Informe o motivo da recusa.',
  });
export type TokenDecisionInput = z.infer<typeof tokenDecisionSchema>;

export const ticketIdsSchema = z
  .object({ ticketIds: z.array(z.uuid()).min(1, 'Escolha ao menos um chamado.').max(50) })
  .strict();
