import { Injectable, InternalServerErrorException } from '@nestjs/common';
import type { TicketStatus, TicketStatusCategory } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TicketStatusesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Primeiro status ativo da categoria, na ordem configurada (ADR-029). */
  async first(category: TicketStatusCategory): Promise<TicketStatus> {
    const status = await this.prisma.ticketStatus.findFirst({
      where: { category, active: true },
      orderBy: { position: 'asc' },
    });
    if (!status) {
      throw new InternalServerErrorException({
        code: 'TICKET_FLOW_MISCONFIGURED',
        message: 'Fluxo de chamados sem status ativo para esta etapa. Revise as configurações.',
      });
    }
    return status;
  }

  list(): Promise<TicketStatus[]> {
    return this.prisma.ticketStatus.findMany({ orderBy: { position: 'asc' } });
  }
}
