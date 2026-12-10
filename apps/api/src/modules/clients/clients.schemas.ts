import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';
import { isValidCnpj, normalizeCnpj } from '../../common/validation/cnpj';

const cnpj = z
  .string()
  .trim()
  .refine(isValidCnpj, 'CNPJ inválido. Confira os 14 números.')
  .transform(normalizeCnpj);

/** Informações adicionais: pares chave/valor (ADR-019). */
const extraInfo = z
  .array(
    z
      .object({
        key: z.string().trim().min(1, 'Informe o nome do campo.').max(60),
        value: z.string().trim().max(500),
      })
      .strict(),
  )
  .max(50);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const createClientSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(160),
    cnpj,
    address: optionalText(300),
    notes: optionalText(4000),
    extraInfo: extraInfo.default([]),
  })
  .strict();
export type CreateClientInput = z.infer<typeof createClientSchema>;

export const updateClientSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(160).optional(),
    cnpj: cnpj.optional(),
    address: optionalText(300),
    notes: optionalText(4000),
    extraInfo: extraInfo.optional(),
  })
  .strict();
export type UpdateClientInput = z.infer<typeof updateClientSchema>;

export const listClientsSchema = paginationSchema.extend({
  search: z.string().trim().max(160).optional(),
  archived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});
export type ListClientsInput = z.infer<typeof listClientsSchema>;
