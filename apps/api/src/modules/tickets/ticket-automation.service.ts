import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { Prisma, TicketStatus, TicketStatusCategory } from '../../generated/prisma/client';
import { withJobLock } from '../../jobs/job-lock';
import { PrismaService } from '../../prisma/prisma.service';
import { transition } from './ticket-lifecycle';
import { TicketFlowService } from './ticket-flow.service';
import { TicketNotifier, type TicketNotice } from './ticket-notifier.service';

const DAY_MS = 86_400_000;
const BATCH = 200;
export const AUTO_CLOSE_NOTE = 'Encerrado automaticamente por falta de retorno.';

export interface AutomationResult {
  firstTransition: number;
  noResponse: number;
  autoClose: number;
}

interface Step {
  key: keyof AutomationResult;
  stage: number;
  from: TicketStatusCategory;
  days: number;
  to: TicketStatus;
}

/**
 * H17 / ADR-029 / ADR-034: avanço por inatividade, a cada 15 min.
 * Dias contados desde a última interação; cada etapa é aplicada uma vez (automationStage) e só
 * se o chamado não mudou desde a leitura (versão): rodar de novo não duplica nada.
 * As etapas rodam de trás para frente, então um chamado avança no máximo uma etapa por execução.
 */
@Injectable()
export class TicketAutomationService {
  private readonly logger = new Logger(TicketAutomationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly flow: TicketFlowService,
    private readonly notifier: TicketNotifier,
  ) {}

  @Cron('*/15 * * * *', { name: 'ticket-automation' })
  async scheduled(): Promise<void> {
    try {
      await withJobLock(this.prisma, 'ticket-automation', async () => {
        const result = await this.runAt(new Date());
        this.logger.log(result, 'Automação de chamados aplicada');
      });
    } catch (error) {
      this.logger.error(
        { error: error instanceof Error ? error.message : 'erro' },
        'Falha na automação de chamados',
      );
    }
  }

  /** Executa com um "agora" explícito (relógio falso nos testes). */
  async runAt(now: Date): Promise<AutomationResult> {
    const flow = await this.flow.resolved();
    const steps: Step[] = [
      {
        key: 'autoClose',
        stage: 3,
        from: 'WAITING_REQUESTER',
        days: flow.autoClose.days,
        to: flow.autoClose.status,
      },
      {
        key: 'noResponse',
        stage: 2,
        from: 'IN_PROGRESS',
        days: flow.noResponse.days,
        to: flow.noResponse.status,
      },
      {
        key: 'firstTransition',
        stage: 1,
        from: 'OPEN',
        days: flow.firstTransition.days,
        to: flow.firstTransition.status,
      },
    ];
    const result: AutomationResult = { firstTransition: 0, noResponse: 0, autoClose: 0 };
    for (const step of steps) {
      result[step.key] = await this.apply(step, now, flow.autoClose.notifyRequester);
    }
    return result;
  }

  private async apply(step: Step, now: Date, notifyOnClose: boolean): Promise<number> {
    const due = await this.prisma.ticket.findMany({
      where: {
        status: { category: step.from },
        automationStage: { lt: step.stage },
        lastActivityAt: { lte: new Date(now.getTime() - step.days * DAY_MS) },
      },
      select: {
        id: true,
        version: true,
        resolutionSeconds: true,
        openPeriodStartedAt: true,
        resolvedAt: true,
        closedAt: true,
        status: { select: { name: true, category: true } },
      },
      orderBy: { lastActivityAt: 'asc' },
      take: BATCH,
    });
    let applied = 0;
    for (const ticket of due) {
      const events: Prisma.TicketEventCreateManyInput[] = [
        {
          ticketId: ticket.id,
          type: 'CHANGE',
          channel: 'SYSTEM',
          changes: [{ field: 'status', from: ticket.status.name, to: step.to.name }],
          createdAt: now,
        },
      ];
      if (step.key === 'noResponse') {
        events.push({
          ticketId: ticket.id,
          type: 'REMINDER',
          channel: 'SYSTEM',
          body: `Cobrança enviada ao requisitante: sem retorno há ${step.days} dias.`,
          createdAt: now,
        });
      }
      if (step.key === 'autoClose') {
        events.push({
          ticketId: ticket.id,
          type: 'SYSTEM',
          channel: 'SYSTEM',
          body: AUTO_CLOSE_NOTE,
          createdAt: now,
        });
      }
      const done = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.ticket.updateMany({
          where: { id: ticket.id, version: ticket.version },
          data: {
            statusId: step.to.id,
            automationStage: step.stage,
            version: { increment: 1 },
            ...transition(ticket, ticket.status.category, step.to.category, now),
          },
        });
        if (updated.count === 0) return false; // alguém mexeu no chamado: fica para a próxima rodada
        await tx.ticketEvent.createMany({ data: events });
        return true;
      });
      if (!done) continue;
      applied += 1;
      const notice: TicketNotice | null =
        step.key === 'noResponse'
          ? { kind: 'reminder', ticketId: ticket.id, actorId: null, days: step.days }
          : step.key === 'autoClose' && notifyOnClose
            ? { kind: 'autoClosed', ticketId: ticket.id, actorId: null }
            : null;
      if (notice) await this.notifier.notify(notice);
    }
    return applied;
  }
}
