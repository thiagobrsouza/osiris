export type SmtpSecurity = 'STARTTLS' | 'SSL' | 'NONE';

export interface SmtpSettings {
  enabled: boolean;
  host: string;
  port: number;
  security: SmtpSecurity;
  user: string;
  fromName: string;
  hasPassword: boolean;
}

export interface ImapSettings {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  hasPassword: boolean;
}

export interface MailSettings {
  smtp: SmtpSettings | null;
  imap: ImapSettings | null;
  active: { smtp: 'custom' | 'env'; imap: 'custom' | 'env' | 'disabled' };
}

export interface AlertSettings {
  licenses: { first: number; final: number };
  assets: { first: number; final: number };
  recipients: { managers: boolean; analysts: boolean; admins: boolean; extraEmails: string[] };
}

export interface ProbeResult {
  ok: boolean;
  message: string;
}

export const MAIL_KEY = ['settings', 'mail'] as const;
export const ALERTS_KEY = ['settings', 'alerts'] as const;
