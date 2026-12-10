/** Variáveis válidas para testes. Nenhum valor aqui é segredo real. */
export const TEST_ENV = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  APP_URL: 'http://localhost:3000',
  API_PORT: '3001',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://osiris:osiris_test@localhost:5433/osiris_test',
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  SESSION_SECRET: 'test-session-secret-with-at-least-32-chars',
  RATE_LIMIT_PER_MINUTE: '100000',
  AUTH_RATE_LIMIT_PER_MINUTE: '100000',
  MAIL_TRANSPORT: 'memory',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'Osiris <test@osiris.local>',
} as const;
