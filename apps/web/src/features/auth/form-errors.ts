import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

/**
 * Leva os erros da API para o formulário: erros por campo vão para o campo,
 * o resto vira a mensagem geral (devolvida).
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldNames: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) return messages.common.errorDescription;
  let general: string | null = error.message;
  for (const field of error.fields) {
    if ((fieldNames as readonly string[]).includes(field.field)) {
      setError(field.field as Path<T>, { message: field.message });
      general = null;
    }
  }
  return general;
}
