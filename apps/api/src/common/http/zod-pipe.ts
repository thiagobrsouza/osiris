import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Valida o corpo/consulta com zod e responde 400 com a lista de campos (formato da API). */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Confira os campos destacados.',
      fields: result.error.issues.map((issue) => ({
        field: issue.path.join('.') || '(corpo)',
        message: issue.message,
      })),
    });
  }
}
