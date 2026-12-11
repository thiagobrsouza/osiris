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

export const ASSET_STATUSES = ['IN_OPERATION', 'MAINTENANCE'] as const;

const fields = {
  name: z.string().trim().min(2, 'Informe o hostname ou nome.').max(120, 'Use até 120 caracteres.'),
  clientId: z.uuid('Escolha o cliente.'),
  modelId: z.uuid('Escolha o modelo.'),
  ownerId: z.uuid().nullable().optional(),
  serial: optionalText(120),
  status: z.enum(ASSET_STATUSES).default('IN_OPERATION'),
  entryDate: isoDate,
  expiryDate: isoDate.nullable().optional(),
  notes: optionalText(4000),
};

const expiryAfterEntry = (v: { entryDate?: string; expiryDate?: string | null }) =>
  !v.entryDate || !v.expiryDate || v.expiryDate >= v.entryDate;
const expiryIssue = {
  path: ['expiryDate'],
  message: 'A garantia não pode ser anterior à data de entrada.',
};

export const createAssetSchema = z.object(fields).strict().refine(expiryAfterEntry, expiryIssue);
export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export const updateAssetSchema = z
  .object({ ...fields, status: z.enum(ASSET_STATUSES) })
  .partial()
  .strict()
  .refine(expiryAfterEntry, expiryIssue);
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;

export const ASSET_SITUATIONS = ['valid', 'expiring', 'expired', 'archived'] as const;

export const listAssetsSchema = paginationSchema
  .extend({
    search: z.string().trim().max(120).optional(),
    status: z.enum(ASSET_STATUSES).optional(),
    clientId: z.uuid().optional(),
    modelId: z.uuid().optional(),
    manufacturerId: z.uuid().optional(),
    typeId: z.uuid().optional(),
    situation: z.enum(ASSET_SITUATIONS).optional(),
    sort: z.enum(['number', 'name', 'client', 'expiryDate']).default('number'),
    dir: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();
export type ListAssetsInput = z.infer<typeof listAssetsSchema>;
