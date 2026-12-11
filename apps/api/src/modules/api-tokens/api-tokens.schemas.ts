import { z } from 'zod';
import { API_TOKEN_SCOPES } from '../../common/auth/api-token-scope';
import { isoDate } from '../../common/validation/dates';

export const createApiTokenSchema = z
  .object({
    name: z
      .string({ error: 'Informe o nome.' })
      .trim()
      .min(3, 'Use pelo menos 3 caracteres.')
      .max(80, 'Use até 80 caracteres.'),
    scopes: z
      .array(z.enum(API_TOKEN_SCOPES, { error: 'Escopo inválido.' }))
      .min(1, 'Escolha pelo menos um escopo.')
      .transform((list) => [...new Set(list)]),
    allClients: z.boolean().default(false),
    clientIds: z.array(z.uuid('Cliente inválido.')).max(500).default([]),
    expiresOn: isoDate.nullable().default(null),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.allClients && value.clientIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientIds'],
        message: 'Escolha os clientes ou marque "Todos os clientes".',
      });
    }
  });
export type CreateApiTokenInput = z.infer<typeof createApiTokenSchema>;
