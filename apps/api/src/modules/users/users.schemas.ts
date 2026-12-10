import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';

/** Perfis internos geridos em Configurações › Usuários (requisitantes ficam no cliente, H07). */
export const INTERNAL_ROLES = ['ADMIN', 'MANAGER', 'ANALYST'] as const;

const clientsSchema = {
  allClients: z.boolean().default(false),
  clientIds: z.array(z.uuid()).max(500).default([]),
};

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120),
    email: z.email('E-mail inválido.').max(254),
    role: z.enum(INTERNAL_ROLES),
    mfaRequired: z.boolean().default(false),
    sendInvite: z.boolean().default(true),
    ...clientsSchema,
  })
  .strict();
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    email: z.email('E-mail inválido.').max(254).optional(),
    role: z.enum(INTERNAL_ROLES).optional(),
    /** PENDING só muda ao ativar a conta (H03). */
    status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
    mfaRequired: z.boolean().optional(),
    allClients: z.boolean().optional(),
    clientIds: z.array(z.uuid()).max(500).optional(),
  })
  .strict();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const listUsersSchema = paginationSchema.extend({
  role: z.enum(INTERNAL_ROLES).optional(),
  status: z.enum(['PENDING', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  search: z.string().trim().max(120).optional(),
});
export type ListUsersInput = z.infer<typeof listUsersSchema>;
