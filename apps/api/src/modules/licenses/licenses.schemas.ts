import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';
import { isoDate } from '../../common/validation/dates';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use até ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const fields = {
  name: z
    .string()
    .trim()
    .min(2, 'Informe o software ou nome da licença.')
    .max(160, 'Use até 160 caracteres.'),
  serialKey: optionalText(200),
  quantity: z
    .number({ error: 'Informe a quantidade.' })
    .int('Use um número inteiro.')
    .min(1, 'A quantidade mínima é 1.')
    .max(100_000, 'Use no máximo 100000.'),
  modelId: z.uuid('Escolha o modelo.'),
  clientId: z.uuid('Escolha o cliente.'),
  entryDate: isoDate,
  expiryDate: isoDate.nullable().optional(),
  notes: optionalText(4000),
};
const expiryAfterEntry = (v: { entryDate?: string; expiryDate?: string | null }) =>
  !v.entryDate || !v.expiryDate || v.expiryDate >= v.entryDate;
const expiryIssue = {
  path: ['expiryDate'],
  message: 'A expiração não pode ser anterior à data de entrada.',
};

export const createLicenseSchema = z.object(fields).strict().refine(expiryAfterEntry, expiryIssue);
export type CreateLicenseInput = z.infer<typeof createLicenseSchema>;

export const updateLicenseSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine(expiryAfterEntry, expiryIssue);
export type UpdateLicenseInput = z.infer<typeof updateLicenseSchema>;

export const LICENSE_SITUATIONS = [
  'available',
  'expiring',
  'exhausted',
  'expired',
  'archived',
] as const;

export const listLicensesSchema = paginationSchema
  .extend({
    search: z.string().trim().max(120).optional(),
    clientId: z.uuid().optional(),
    situation: z.enum(LICENSE_SITUATIONS).optional(),
    sort: z.enum(['name', 'entryDate', 'expiryDate', 'quantity']).default('name'),
    dir: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();
export type ListLicensesInput = z.infer<typeof listLicensesSchema>;

/** H24: associação em lote (cada licença a cada ativo), tudo ou nada. */
export const assignSchema = z
  .object({
    licenseIds: z.array(z.uuid()).min(1, 'Escolha ao menos uma licença.').max(100),
    assetIds: z.array(z.uuid()).min(1, 'Escolha ao menos um ativo.').max(500),
  })
  .strict();
export type AssignInput = z.infer<typeof assignSchema>;
