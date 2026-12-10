import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';

const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[\d\s()+-]*$/, 'Use só números, espaços e ( ) + -.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const createRequesterSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120),
    email: z.email('E-mail inválido.').max(254),
    phone,
    sendInvite: z.boolean().default(true),
  })
  .strict();
export type CreateRequesterInput = z.infer<typeof createRequesterSchema>;

export const updateRequesterSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    email: z.email('E-mail inválido.').max(254).optional(),
    phone,
    /** H07: inativar (não entra mais) ou reativar. Pendente só muda ao aceitar o convite. */
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  })
  .strict();
export type UpdateRequesterInput = z.infer<typeof updateRequesterSchema>;

export const listRequestersSchema = paginationSchema.extend({
  status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE', 'ANONYMIZED']).optional(),
  /** Abas da tela: atuais (ativos e pendentes) ou inativos (inclui anonimizados). */
  group: z.enum(['current', 'inactive']).optional(),
  search: z.string().trim().max(120).optional(),
});
export type ListRequestersInput = z.infer<typeof listRequestersSchema>;
