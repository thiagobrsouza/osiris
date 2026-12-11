import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { smtpTransportOptions } from '../settings/mail-probe';
import type { ResolvedSmtp } from '../settings/mail-settings';
import { MailSettingsService } from '../settings/mail-settings.service';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Porta de saída de e-mail (spec 07: integração atrás de adapter). */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

/**
 * Envio real por SMTP: o da tela "Definições de alerta" se ativo, senão o do .env (H20).
 * Em dev, o Mailpit captura tudo em http://localhost:8025.
 */
@Injectable()
export class SmtpMailer extends Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private current: { config: ResolvedSmtp; transport: Transporter } | null = null;

  constructor(private readonly settings: MailSettingsService) {
    super();
  }

  async send(message: MailMessage): Promise<void> {
    const config = await this.settings.resolveSmtp();
    if (this.current?.config !== config) {
      this.current?.transport.close();
      this.current = {
        config,
        transport: nodemailer.createTransport(smtpTransportOptions(config)),
      };
    }
    await this.current.transport.sendMail({ from: config.from, ...message });
    // Sem destinatário nem conteúdo no log (dados pessoais e códigos).
    this.logger.log({ subject: message.subject }, 'E-mail enviado');
  }
}

/** Implementação em memória para testes: guarda as mensagens enviadas. */
@Injectable()
export class MemoryMailer extends Mailer {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  /** Última mensagem enviada para o endereço. */
  lastTo(address: string): MailMessage | undefined {
    return [...this.sent].reverse().find((m) => m.to === address);
  }

  clear(): void {
    this.sent.length = 0;
  }
}
