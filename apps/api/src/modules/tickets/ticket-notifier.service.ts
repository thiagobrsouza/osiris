import { Injectable } from '@nestjs/common';

/** Ponto único das notificações por e-mail do chamado (preenchido na T030). */
export type TicketNotice =
  | { kind: 'opened'; ticketId: string }
  | { kind: 'requesterReplied'; ticketId: string; eventId: string }
  | { kind: 'reopened'; ticketId: string }
  | { kind: 'publicReply'; ticketId: string; eventId: string }
  | { kind: 'statusChanged'; ticketId: string }
  | { kind: 'assigned'; ticketId: string };

@Injectable()
export class TicketNotifier {
  async notify(_notice: TicketNotice): Promise<void> {}
}
