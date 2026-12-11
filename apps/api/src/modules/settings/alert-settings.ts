import { z } from 'zod';

export const ALERT_SETTING_KEY = 'alerts';

const days = z
  .number({ error: 'Informe um número inteiro de dias.' })
  .int('Use um número inteiro de dias.')
  .min(1, 'Use pelo menos 1 dia.')
  .max(365, 'Use no máximo 365 dias.');

const marks = z.object({ first: days, final: days }).refine((v) => v.first > v.final, {
  path: ['final'],
  message: 'O reforço final precisa ser mais perto do vencimento que o primeiro aviso.',
});

/**
 * H25 / ADR-031: dois marcos por tipo (dias antes do vencimento) e destinatários.
 * Gerentes e analistas são os associados ao cliente do item (ou com "todos os clientes").
 */
export const alertSettingsSchema = z
  .object({
    licenses: marks.prefault({ first: 30, final: 7 }),
    assets: marks.prefault({ first: 30, final: 7 }),
    recipients: z
      .object({
        managers: z.boolean().default(true),
        analysts: z.boolean().default(true),
        admins: z.boolean().default(false),
        extraEmails: z
          .array(z.email('E-mail inválido.').transform((v) => v.toLowerCase()))
          .max(20, 'Use até 20 e-mails.')
          .default([]),
      })
      .prefault({}),
  })
  .strict();
export type AlertSettings = z.infer<typeof alertSettingsSchema>;

export const DEFAULT_ALERT_SETTINGS: AlertSettings = alertSettingsSchema.parse({});

export function parseAlertSettings(value: unknown): AlertSettings {
  const parsed = alertSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_ALERT_SETTINGS;
}
