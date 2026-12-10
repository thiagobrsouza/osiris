import { z } from 'zod';
import { PASSWORD_ABSOLUTE_MIN } from '../../common/security/password';

export const SECURITY_SETTING_KEY = 'security';

/** Configuração de segurança (só admin altera, H20). Valores padrão da spec. */
export const securitySettingsSchema = z.object({
  passwordMinLength: z.number().int().min(PASSWORD_ABSOLUTE_MIN).max(64).default(12),
  sessionIdleMinutes: z
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .default(8 * 60),
  maxLoginAttempts: z.number().int().min(3).max(20).default(5),
  lockMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .default(15),
});

export type SecuritySettings = z.infer<typeof securitySettingsSchema>;

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = securitySettingsSchema.parse({});

/** Lê o valor salvo; campos ausentes ou inválidos voltam ao padrão. */
export function parseSecuritySettings(value: unknown): SecuritySettings {
  const result = securitySettingsSchema.safeParse(value ?? {});
  return result.success ? result.data : DEFAULT_SECURITY_SETTINGS;
}
