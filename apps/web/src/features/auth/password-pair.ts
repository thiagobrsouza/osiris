import { z } from 'zod';
import { messages } from '@/messages/pt-BR';

/** Nova senha + confirmação, com o mínimo da política (padrão 12, nunca menos de 8). */
export function passwordPairSchema(min: number) {
  return z
    .object({
      password: z.string().min(min, messages.auth.passwordMin(min)).max(128),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      message: messages.auth.passwordsDiffer,
      path: ['confirm'],
    });
}

export const DEFAULT_PASSWORD_MIN = 12;
