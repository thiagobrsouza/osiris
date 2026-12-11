import { Injectable } from '@nestjs/common';
import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import type { ResolvedImap, ResolvedSmtp } from './mail-settings';

/** Transporte nodemailer para a configuração (STARTTLS exige TLS após o EHLO). */
export function smtpTransportOptions(smtp: ResolvedSmtp) {
  return {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.security === 'SSL',
    requireTLS: smtp.security === 'STARTTLS',
    ignoreTLS: smtp.security === 'NONE',
    auth: smtp.user && smtp.password ? { user: smtp.user, pass: smtp.password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  };
}

/** "Testar conexão" (H20): conecta e autentica, sem enviar nada. */
@Injectable()
export class MailProbe {
  async smtp(smtp: ResolvedSmtp): Promise<void> {
    const transport = nodemailer.createTransport(smtpTransportOptions(smtp));
    try {
      await transport.verify();
    } finally {
      transport.close();
    }
  }

  async imap(imap: ResolvedImap): Promise<void> {
    const client = new ImapFlow({
      host: imap.host,
      port: imap.port,
      secure: imap.secure,
      auth: { user: imap.user, pass: imap.password },
      logger: false,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
    });
    await client.connect();
    await client.logout().catch(() => undefined);
  }
}
