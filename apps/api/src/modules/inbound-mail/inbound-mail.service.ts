import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { withJobLock } from '../../jobs/job-lock';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PortalTicketsService } from '../tickets/portal-tickets.service';
import { TicketNotifier } from '../tickets/ticket-notifier.service';
import { Mailbox, type InboundMessage } from './mailbox';
import { protocolFromSubject, stripQuotedReply } from './reply-text';

export type InboundOutcome =
  | 'replied'
  | 'reopened'
  | 'reopen-expired'
  | 'duplicate'
  | 'no-protocol'
  | 'unknown-ticket'
  | 'wrong-sender'
  | 'empty';

/**
 * H13 / ADR-010: respostas por e-mail entram no histórico como se fossem pela web.
 * Só aceita o requisitante do chamado; o resto é ignorado e fica no log técnico
 * (sem endereço nem conteúdo). Toda mensagem lida é marcada como processada.
 */
@Injectable()
export class InboundMailService {
  private readonly logger = new Logger(InboundMailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailbox: Mailbox,
    private readonly portal: PortalTicketsService,
    private readonly notifier: TicketNotifier,
    private readonly settings: SettingsService,
  ) {}

  get enabled(): boolean {
    return this.mailbox.enabled;
  }

  @Cron('* * * * *', { name: 'inbound-mail' })
  async scheduled(): Promise<void> {
    if (!this.mailbox.enabled) return;
    try {
      await withJobLock(this.prisma, 'inbound-mail', async () => {
        await this.poll();
      });
    } catch (error) {
      this.logger.error(
        { error: error instanceof Error ? error.message : 'erro' },
        'Falha ao ler a caixa de entrada',
      );
    }
  }

  async poll(): Promise<InboundOutcome[]> {
    const messages = await this.mailbox.fetch();
    const outcomes: InboundOutcome[] = [];
    const done: string[] = [];
    for (const message of messages) {
      let outcome: InboundOutcome;
      try {
        outcome = await this.handle(message);
      } catch (error) {
        // Erro de negócio inesperado: registra e segue; a mensagem não volta em loop.
        this.logger.error(
          { error: error instanceof Error ? error.message : 'erro' },
          'Falha ao processar e-mail',
        );
        outcome = 'unknown-ticket';
      }
      outcomes.push(outcome);
      done.push(message.uid);
      if (outcome !== 'replied' && outcome !== 'reopened') {
        this.logger.warn(
          { outcome, protocol: protocolFromSubject(message.subject) },
          'E-mail recebido ignorado',
        );
      }
    }
    await this.mailbox.markProcessed(done);
    return outcomes;
  }

  private async handle(message: InboundMessage): Promise<InboundOutcome> {
    const number = protocolFromSubject(message.subject);
    if (number === null) return 'no-protocol';
    if (
      await this.prisma.ticketEvent.findUnique({ where: { emailMessageId: message.messageId } })
    ) {
      return 'duplicate';
    }
    const ticket = await this.prisma.ticket.findUnique({
      where: { number },
      select: {
        id: true,
        closedAt: true,
        status: { select: { category: true } },
        requester: { select: { id: true, email: true, status: true } },
      },
    });
    if (!ticket) return 'unknown-ticket';
    const sender = message.from.trim().toLowerCase();
    if (
      !ticket.requester.email ||
      ticket.requester.email !== sender ||
      ticket.requester.status === 'ANONYMIZED'
    ) {
      return 'wrong-sender';
    }
    const body = stripQuotedReply(message.text);
    if (!body) return 'empty';
    const origin = { channel: 'EMAIL' as const, emailMessageId: message.messageId };
    const requester = { id: ticket.requester.id };

    if (ticket.status.category === 'CLOSED') {
      const { reopenDays } = await this.settings.getTicketFlow();
      const expired =
        !ticket.closedAt || Date.now() - ticket.closedAt.getTime() > reopenDays * 86_400_000;
      if (expired) {
        await this.notifier.notify({
          kind: 'reopenExpired',
          ticketId: ticket.id,
          actorId: null,
          reopenDays,
        });
        return 'reopen-expired';
      }
      await this.portal.reopen(requester, ticket.id, { reason: body }, origin);
      return 'reopened';
    }
    await this.portal.reply(requester, ticket.id, { body }, origin);
    return 'replied';
  }
}
