import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PrismaService } from '../../prisma/prisma.service';
import { Mailer } from '../notifications/mailer';
import { ticketEmail } from '../notifications/templates';
import { protocol } from './ticket-lifecycle';

/** Quem agiu (nulo = sistema) não recebe aviso da própria ação. */
export type TicketNotice = { ticketId: string; actorId: string | null } & (
  | { kind: 'opened' }
  | { kind: 'requesterReplied'; eventId: string }
  | { kind: 'reopened'; reason: string }
  | { kind: 'publicReply'; eventId: string }
  | { kind: 'statusChanged' }
  | { kind: 'assigned' }
  | { kind: 'reminder'; days: number }
  | { kind: 'autoClosed' }
  | { kind: 'reopenExpired'; reopenDays: number }
);

interface Recipient {
  id: string;
  name: string;
  email: string | null;
}

/** H13/H15: e-mails do chamado. Falha no envio não desfaz a ação (fica no log técnico). */
@Injectable()
export class TicketNotifier {
  private readonly logger = new Logger(TicketNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async notify(notice: TicketNotice): Promise<void> {
    try {
      await this.send(notice);
    } catch (error) {
      this.logger.error(
        {
          kind: notice.kind,
          ticketId: notice.ticketId,
          error: error instanceof Error ? error.message : 'erro',
        },
        'Falha ao enviar e-mail do chamado',
      );
    }
  }

  private async send(notice: TicketNotice): Promise<void> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: notice.ticketId },
      select: {
        id: true,
        number: true,
        subject: true,
        description: true,
        status: { select: { name: true } },
        requester: { select: { id: true, name: true, email: true } },
        assignee: { select: { id: true, name: true, email: true } },
      },
    });
    if (!ticket) return;
    const base = this.config.APP_URL.replace(/\/$/, '');
    const portalLink = `${base}/portal/tickets/${ticket.id}`;
    const internalLink = `${base}/tickets/${ticket.id}`;
    const common = { protocol: protocol(ticket.number), ticketSubject: ticket.subject };
    const eventBody = async (eventId: string) =>
      (await this.prisma.ticketEvent.findUnique({ where: { id: eventId }, select: { body: true } }))
        ?.body ?? null;

    switch (notice.kind) {
      case 'opened':
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: 'Chamado aberto',
          intro: 'Recebemos seu chamado. Acompanhe o andamento e responda pelo portal.',
          quote: ticket.description,
          link: portalLink,
          linkLabel: 'Acompanhar chamado',
        });
      case 'publicReply':
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: 'Nova resposta',
          intro: 'A equipe de suporte respondeu ao seu chamado:',
          quote: await eventBody(notice.eventId),
          link: portalLink,
          linkLabel: 'Responder',
        });
      case 'statusChanged':
        if (notice.actorId === ticket.requester.id) {
          return this.mail(notice, ticket.assignee, {
            ...common,
            headline: `${ticket.status.name} pelo requisitante`,
            intro: `${ticket.requester.name} mudou o status do chamado para "${ticket.status.name}".`,
            link: internalLink,
            linkLabel: 'Abrir chamado',
          });
        }
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: `Status: ${ticket.status.name}`,
          intro: `O status do seu chamado mudou para "${ticket.status.name}".`,
          link: portalLink,
          linkLabel: 'Acompanhar chamado',
        });
      case 'requesterReplied':
        return this.mail(notice, ticket.assignee, {
          ...common,
          headline: 'Nova resposta do requisitante',
          intro: `${ticket.requester.name} respondeu ao chamado:`,
          quote: await eventBody(notice.eventId),
          link: internalLink,
          linkLabel: 'Abrir chamado',
        });
      case 'reopened':
        return this.mail(notice, ticket.assignee, {
          ...common,
          headline: 'Chamado reaberto',
          intro: `${ticket.requester.name} reabriu o chamado. Motivo:`,
          quote: notice.reason,
          link: internalLink,
          linkLabel: 'Abrir chamado',
        });
      case 'reminder':
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: 'Aguardando seu retorno',
          intro: `Seu chamado está sem retorno há ${notice.days} dias. Responda para continuarmos o atendimento; sem resposta, ele será encerrado automaticamente.`,
          link: portalLink,
          linkLabel: 'Responder',
        });
      case 'autoClosed':
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: 'Chamado encerrado sem resposta',
          intro:
            'Encerramos o chamado por falta de retorno. Se ainda precisar de ajuda, reabra-o pelo portal dentro do prazo ou abra um novo chamado.',
          link: portalLink,
          linkLabel: 'Ver chamado',
        });
      case 'reopenExpired':
        return this.mail(notice, ticket.requester, {
          ...common,
          headline: 'Chamado encerrado',
          intro: `Recebemos sua resposta, mas este chamado foi fechado há mais de ${notice.reopenDays} dias e não pode ser reaberto. Se o problema continua, abra um novo chamado pelo portal.`,
          link: `${base}/portal`,
          linkLabel: 'Abrir novo chamado',
        });
      case 'assigned':
        return this.mail(notice, ticket.assignee, {
          ...common,
          headline: 'Chamado atribuído a você',
          intro: 'Este chamado agora está sob sua responsabilidade.',
          quote: ticket.description,
          link: internalLink,
          linkLabel: 'Abrir chamado',
        });
    }
  }

  private async mail(
    notice: TicketNotice,
    to: Recipient | null,
    content: Omit<Parameters<typeof ticketEmail>[0], 'name'>,
  ): Promise<void> {
    if (!to?.email || to.id === notice.actorId) return;
    const email = ticketEmail({ ...content, name: to.name });
    await this.mailer.send({ to: to.email, ...email });
  }
}
