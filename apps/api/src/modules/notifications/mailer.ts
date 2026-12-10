import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';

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

/** Envio real por SMTP (em dev, o Mailpit captura tudo em http://localhost:8025). */
@Injectable()
export class SmtpMailer extends Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transport: Transporter;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
    this.transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.config.SMTP_FROM, ...message });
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
