import { z } from 'zod';
import { paginationSchema } from '../../common/http/pagination';

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(30, 'Cada tag pode ter até 30 caracteres.')
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u, 'Use letras, números, espaço, ponto, hífen ou _.');

const fields = {
  title: z.string().trim().min(3, 'Informe o título.').max(200, 'Use até 200 caracteres.'),
  contentMd: z
    .string()
    .trim()
    .min(10, 'Escreva o conteúdo do artigo.')
    .max(100_000, 'Use até 100.000 caracteres.'),
  category: z.string().trim().min(2, 'Informe a categoria.').max(80, 'Use até 80 caracteres.'),
  tags: z
    .array(tag)
    .max(10, 'Use até 10 tags.')
    .transform((tags) => [...new Set(tags)])
    .default([]),
};

export const createArticleSchema = z.object(fields).strict();
export type CreateArticleInput = z.infer<typeof createArticleSchema>;

export const updateArticleSchema = z.object(fields).partial().strict();
export type UpdateArticleInput = z.infer<typeof updateArticleSchema>;

export const listArticlesSchema = paginationSchema.extend({
  search: z.string().trim().max(200).optional(),
  category: z.string().trim().max(80).optional(),
  tag: z.string().trim().toLowerCase().max(30).optional(),
});
export type ListArticlesInput = z.infer<typeof listArticlesSchema>;
