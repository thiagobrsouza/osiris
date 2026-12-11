import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma, TicketStatus, TicketStatusCategory } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  parseTicketFlowSettings,
  TICKET_FLOW_SETTING_KEY,
  type TicketFlowSettings,
} from '../settings/ticket-flow-settings';

export type FlowStage = 'firstTransition' | 'noResponse' | 'autoClose';

/** Categoria exigida no destino de cada etapa (fluxo linear do ADR-029). */
export const STAGE_CATEGORY: Record<FlowStage, TicketStatusCategory> = {
  firstTransition: 'IN_PROGRESS',
  noResponse: 'WAITING_REQUESTER',
  autoClose: 'CLOSED',
};

export interface ResolvedFlow {
  reopenDays: number;
  firstTransition: { days: number; status: TicketStatus };
  noResponse: { days: number; status: TicketStatus };
  autoClose: { days: number; status: TicketStatus; notifyRequester: boolean };
}

/** H18: lê e grava o fluxo; status nulo vira o padrão da categoria. */
@Injectable()
export class TicketFlowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<TicketFlowSettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: TICKET_FLOW_SETTING_KEY } });
    const flow = parseTicketFlowSettings(row?.value);
    const resolved = await this.resolve(flow);
    return {
      ...flow,
      firstTransition: { ...flow.firstTransition, statusId: resolved.firstTransition.status.id },
      noResponse: { ...flow.noResponse, statusId: resolved.noResponse.status.id },
      autoClose: { ...flow.autoClose, statusId: resolved.autoClose.status.id },
    };
  }

  async resolved(): Promise<ResolvedFlow> {
    const row = await this.prisma.setting.findUnique({ where: { key: TICKET_FLOW_SETTING_KEY } });
    return this.resolve(parseTicketFlowSettings(row?.value));
  }

  async update(
    actorId: string,
    input: TicketFlowSettings,
    ip?: string,
  ): Promise<TicketFlowSettings> {
    const fields: Array<{ field: string; message: string }> = [];
    if (input.autoClose.days <= input.noResponse.days) {
      fields.push({
        field: 'autoClose.days',
        message: 'Use mais dias que a etapa "sem retorno do requisitante".',
      });
    }
    for (const stage of Object.keys(STAGE_CATEGORY) as FlowStage[]) {
      const id = input[stage].statusId;
      if (!id) continue;
      const status = await this.prisma.ticketStatus.findUnique({ where: { id } });
      if (!status || !status.active || status.category !== STAGE_CATEGORY[stage]) {
        fields.push({
          field: `${stage}.statusId`,
          message: 'Escolha um status ativo desta etapa.',
        });
      }
    }
    if (fields.length > 0) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION',
        message: fields[0]!.message,
        fields,
      });
    }
    const value = input as unknown as Prisma.InputJsonObject;
    await this.prisma.setting.upsert({
      where: { key: TICKET_FLOW_SETTING_KEY },
      update: { value },
      create: { key: TICKET_FLOW_SETTING_KEY, value },
    });
    await this.audit.record({
      actorId,
      actorType: 'USER',
      action: 'settings.ticketFlow.updated',
      entity: 'Setting',
      entityId: TICKET_FLOW_SETTING_KEY,
      ip,
      summary: value,
    });
    return this.get();
  }

  /** IDs de status usados no fluxo salvo (não podem ser desativados nem excluídos). */
  async referencedStatusIds(): Promise<string[]> {
    const flow = await this.resolved();
    return [flow.firstTransition.status.id, flow.noResponse.status.id, flow.autoClose.status.id];
  }

  private async resolve(flow: TicketFlowSettings): Promise<ResolvedFlow> {
    const statuses = await this.prisma.ticketStatus.findMany({
      where: { active: true },
      orderBy: { position: 'asc' },
    });
    const pick = (stage: FlowStage, id: string | null): TicketStatus => {
      const category = STAGE_CATEGORY[stage];
      const ofCategory = statuses.filter((s) => s.category === category);
      const chosen =
        (id && ofCategory.find((s) => s.id === id)) ||
        // "Encerrado sem resposta" é o último fechado; nas outras etapas, o primeiro da categoria.
        (stage === 'autoClose' ? ofCategory.at(-1) : ofCategory[0]);
      if (!chosen) {
        throw new UnprocessableEntityException({
          code: 'TICKET_FLOW_MISCONFIGURED',
          message:
            'Fluxo de chamados sem status ativo para uma das etapas. Revise as configurações.',
        });
      }
      return chosen;
    };
    return {
      reopenDays: flow.reopenDays,
      firstTransition: {
        days: flow.firstTransition.days,
        status: pick('firstTransition', flow.firstTransition.statusId),
      },
      noResponse: {
        days: flow.noResponse.days,
        status: pick('noResponse', flow.noResponse.statusId),
      },
      autoClose: {
        days: flow.autoClose.days,
        notifyRequester: flow.autoClose.notifyRequester,
        status: pick('autoClose', flow.autoClose.statusId),
      },
    };
  }
}
