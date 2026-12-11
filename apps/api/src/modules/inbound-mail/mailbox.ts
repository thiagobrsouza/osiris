import { Inject, Injectable, Logger } from '@nestjs/common';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';

/** E-mail recebido, já reduzido ao que o sistema usa. */
export interface InboundMessage {
  /** Identificador na caixa (para marcar como processado). */
  uid: string;
  /** Message-ID do cabeçalho (dedupe). */
  messageId: string;
  from: string;
  subject: string;
  text: string;
}

/** Porta de entrada de e-mail (spec 07 / ADR-010): IMAP real ou memória nos testes. */
export abstract class Mailbox {
  abstract readonly enabled: boolean;
  /** Mensagens ainda não processadas. */
  abstract fetch(): Promise<InboundMessage[]>;
  /** Marca como processada (lida), aceita ou ignorada, para não voltar na próxima leitura. */
  abstract markProcessed(uids: readonly string[]): Promise<void>;
}

/** Sem IMAP configurado: o envio continua e o recebimento fica desativado (H13). */
export class DisabledMailbox extends Mailbox {
  readonly enabled = false;
  fetch(): Promise<InboundMessage[]> {
    return Promise.resolve([]);
  }
  markProcessed(): Promise<void> {
    return Promise.resolve();
  }
}

/** Para testes: mensagens colocadas pelo próprio teste. */
@Injectable()
export class MemoryMailbox extends Mailbox {
  readonly enabled = true;
  readonly inbox: InboundMessage[] = [];

  deliver(message: Omit<InboundMessage, 'uid' | 'messageId'> & { messageId?: string }): string {
    const uid = String(this.inbox.length + 1 + Math.random());
    const messageId = message.messageId ?? `<${uid}@teste.test>`;
    this.inbox.push({ ...message, uid, messageId });
    return messageId;
  }

  fetch(): Promise<InboundMessage[]> {
    return Promise.resolve([...this.inbox]);
  }

  markProcessed(uids: readonly string[]): Promise<void> {
    for (const uid of uids) {
      const index = this.inbox.findIndex((m) => m.uid === uid);
      if (index >= 0) this.inbox.splice(index, 1);
    }
    return Promise.resolve();
  }
}

const MAX_PER_RUN = 50;

/** Leitura da caixa dedicada (ex.: chamados@empresa) por IMAP. */
@Injectable()
export class ImapMailbox extends Mailbox {
  readonly enabled = true;
  private readonly logger = new Logger(ImapMailbox.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  private client(): ImapFlow {
    return new ImapFlow({
      host: this.config.IMAP_HOST,
      port: this.config.IMAP_PORT,
      secure: this.config.IMAP_SECURE,
      auth: { user: this.config.IMAP_USER, pass: this.config.IMAP_PASSWORD },
      logger: false,
    });
  }

  async fetch(): Promise<InboundMessage[]> {
    const client = this.client();
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const uids = ((await client.search({ seen: false }, { uid: true })) || []).slice(
        0,
        MAX_PER_RUN,
      );
      const messages: InboundMessage[] = [];
      for (const uid of uids) {
        const item = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!item || !item.source) continue;
        const parsed = await simpleParser(item.source);
        messages.push({
          uid: String(uid),
          messageId: parsed.messageId ?? `<imap-${uid}@${this.config.IMAP_HOST}>`,
          from: parsed.from?.value[0]?.address ?? '',
          subject: parsed.subject ?? '',
          text: parsed.text ?? '',
        });
      }
      return messages;
    } finally {
      lock.release();
      await client.logout().catch(() => undefined);
    }
  }

  async markProcessed(uids: readonly string[]): Promise<void> {
    if (uids.length === 0) return;
    const client = this.client();
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      await client.messageFlagsAdd(uids.join(','), ['\\Seen'], { uid: true });
    } catch (error) {
      this.logger.error(
        { error: error instanceof Error ? error.message : 'erro' },
        'Falha ao marcar e-mails como lidos',
      );
    } finally {
      lock.release();
      await client.logout().catch(() => undefined);
    }
  }
}
