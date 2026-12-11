import { Injectable, Logger } from '@nestjs/common';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { ResolvedImap } from '../settings/mail-settings';
import { MailSettingsService } from '../settings/mail-settings.service';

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
  /** Sem IMAP (tela ou .env), o recebimento fica desativado (H13). */
  abstract isEnabled(): Promise<boolean>;
  /** Mensagens ainda não processadas. */
  abstract fetch(): Promise<InboundMessage[]>;
  /** Marca como processada (lida), aceita ou ignorada, para não voltar na próxima leitura. */
  abstract markProcessed(uids: readonly string[]): Promise<void>;
}

/** Para testes: mensagens colocadas pelo próprio teste. */
@Injectable()
export class MemoryMailbox extends Mailbox {
  enabled = true;

  isEnabled(): Promise<boolean> {
    return Promise.resolve(this.enabled);
  }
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
  private readonly logger = new Logger(ImapMailbox.name);

  constructor(private readonly settings: MailSettingsService) {
    super();
  }

  async isEnabled(): Promise<boolean> {
    return (await this.settings.resolveImap()) !== null;
  }

  private async client(): Promise<{ client: ImapFlow; imap: ResolvedImap }> {
    const imap = await this.settings.resolveImap();
    if (!imap) throw new Error('IMAP não configurado.');
    const client = new ImapFlow({
      host: imap.host,
      port: imap.port,
      secure: imap.secure,
      auth: { user: imap.user, pass: imap.password },
      logger: false,
    });
    return { client, imap };
  }

  async fetch(): Promise<InboundMessage[]> {
    const { client, imap } = await this.client();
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
          messageId: parsed.messageId ?? `<imap-${uid}@${imap.host}>`,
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
    const { client } = await this.client();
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
