import { z } from 'zod';

export const SMTP_SETTING_KEY = 'mail.smtp';
export const IMAP_SETTING_KEY = 'mail.imap';

const host = z.string().trim().min(1, 'Informe o host.').max(255, 'Use até 255 caracteres.');
const port = z
  .number({ error: 'Informe a porta.' })
  .int('Use um número inteiro.')
  .min(1, 'Porta entre 1 e 65535.')
  .max(65535, 'Porta entre 1 e 65535.');
/** Vazio ou ausente = manter a senha guardada (ela nunca volta para a tela). */
const password = z.string().max(500).optional();

export const SMTP_SECURITY = ['STARTTLS', 'SSL', 'NONE'] as const;
export type SmtpSecurity = (typeof SMTP_SECURITY)[number];

/** H20: SMTP da tela (sobrepõe o .env quando "Ativo no sistema"). */
export const smtpInputSchema = z
  .object({
    enabled: z.boolean(),
    host,
    port,
    security: z.enum(SMTP_SECURITY),
    user: z.email('Informe o e-mail remetente.').max(255),
    fromName: z.string().trim().min(1, 'Informe o nome de exibição.').max(120),
    password,
  })
  .strict();
export type SmtpInput = z.infer<typeof smtpInputSchema>;

export const imapInputSchema = z
  .object({
    enabled: z.boolean(),
    host,
    port,
    secure: z.boolean(),
    user: z.string().trim().min(1, 'Informe o usuário.').max(255),
    password,
  })
  .strict();
export type ImapInput = z.infer<typeof imapInputSchema>;

/** O que fica no banco (sem a senha, que vai em secretEnc). */
export type StoredSmtp = Omit<SmtpInput, 'password'>;
export type StoredImap = Omit<ImapInput, 'password'>;

export function parseStoredSmtp(value: unknown): StoredSmtp | null {
  const parsed = smtpInputSchema.omit({ password: true }).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseStoredImap(value: unknown): StoredImap | null {
  const parsed = imapInputSchema.omit({ password: true }).safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Configuração pronta para conectar (banco ou .env). */
export interface ResolvedSmtp {
  source: 'custom' | 'env';
  host: string;
  port: number;
  security: SmtpSecurity;
  user: string;
  password: string;
  from: string;
}

export interface ResolvedImap {
  source: 'custom' | 'env';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
}

/** Remove a senha de qualquer texto (mensagens de erro do servidor). */
export function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join('••••') : text;
}
