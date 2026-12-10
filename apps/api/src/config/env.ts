import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const base64Key32 = z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
  message: 'deve ser uma chave de 32 bytes em base64 (gere com `run setup`)',
});

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_URL: z.url(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.url(),
  ENCRYPTION_KEY: base64Key32,
  SESSION_SECRET: z.string().min(32, 'deve ter pelo menos 32 caracteres (gere com `run setup`)'),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(10).default(600),
  AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(10),
  /** smtp (padrão) ou memory (testes automatizados). */
  MAIL_TRANSPORT: z.enum(['smtp', 'memory']).default('smtp'),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_SECURE: booleanString,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  SMTP_FROM: z.string().min(3),
  IMAP_HOST: z.string().optional().default(''),
  IMAP_PORT: z.coerce.number().int().min(1).max(65535).default(993),
  IMAP_SECURE: booleanString,
  IMAP_USER: z.string().optional().default(''),
  IMAP_PASSWORD: z.string().optional().default(''),
});

export type AppConfig = z.infer<typeof envSchema>;

export class InvalidEnvironmentError extends Error {
  constructor(public readonly problems: string[]) {
    super(
      `Configuração inválida no .env:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
        'Confira o arquivo .env.example ou rode `run setup`.',
    );
    this.name = 'InvalidEnvironmentError';
  }
}

/** Lê e valida as variáveis de ambiente. Lança erro listando todas as variáveis com problema. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const name = issue.path.join('.') || '(raiz)';
      const value = env[name];
      const message = value === undefined || value === '' ? 'é obrigatória' : issue.message;
      return `${name}: ${message}`;
    });
    throw new InvalidEnvironmentError(problems);
  }
  return result.data;
}
