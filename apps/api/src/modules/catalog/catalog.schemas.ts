import { z } from 'zod';

const notes = z
  .string()
  .trim()
  .max(2000, 'Use até 2000 caracteres.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();
const name = (max: number) =>
  z.string().trim().min(2, 'Informe o nome.').max(max, `Use até ${max} caracteres.`);

/** Tipo e fabricante: nome e notas (H22). */
export const catalogItemSchema = z.object({ name: name(80), notes }).strict();
export type CatalogItemInput = z.infer<typeof catalogItemSchema>;
export const updateCatalogItemSchema = catalogItemSchema.partial().strict();
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;

export const modelSchema = z
  .object({
    name: name(120),
    manufacturerId: z.uuid('Escolha o fabricante.'),
    typeId: z.uuid('Escolha o tipo.'),
    notes,
  })
  .strict();
export type ModelInput = z.infer<typeof modelSchema>;
export const updateModelSchema = modelSchema.partial().strict();
export type UpdateModelInput = z.infer<typeof updateModelSchema>;
