import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { TicketStatus } from '../../generated/prisma/client';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TicketFlowService } from './ticket-flow.service';
import type { CreateTicketStatusInput, UpdateTicketStatusInput } from './ticket-statuses.schemas';

const NAME_TAKEN = 'Já existe um status com este nome.';

/** H18: cadastro de status. "Aberto" é fixo; status em uso só pode ser desativado. */
@Injectable()
export class TicketStatusAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flow: TicketFlowService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<Array<TicketStatus & { ticketCount: number }>> {
    const rows = await this.prisma.ticketStatus.findMany({
      orderBy: { position: 'asc' },
      include: { _count: { select: { tickets: true } } },
    });
    return rows.map(({ _count, ...row }) => ({ ...row, ticketCount: _count.tickets }));
  }

  async create(
    actorId: string,
    input: CreateTicketStatusInput,
    ip?: string,
  ): Promise<TicketStatus> {
    await this.assertNameFree(input.name);
    const last = await this.prisma.ticketStatus.aggregate({ _max: { position: true } });
    const status = await this.prisma.ticketStatus.create({
      data: { ...input, position: (last._max.position ?? 0) + 1 },
    });
    await this.record(actorId, 'ticketStatus.created', status.id, ip, {
      name: status.name,
      category: status.category,
    });
    return status;
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateTicketStatusInput,
    ip?: string,
  ): Promise<TicketStatus> {
    const status = await this.find(id);
    if (
      status.system &&
      (input.name !== undefined || input.category !== undefined || input.active === false)
    ) {
      throw new UnprocessableEntityException({
        code: 'STATUS_SYSTEM',
        message: 'O status inicial "Aberto" é fixo: só a cor e a ordem podem mudar.',
      });
    }
    if (input.name !== undefined && input.name.toLowerCase() !== status.name.toLowerCase()) {
      await this.assertNameFree(input.name, id);
    }
    if (input.category !== undefined && input.category !== status.category) {
      if ((await this.prisma.ticket.count({ where: { statusId: id } })) > 0) {
        throw new UnprocessableEntityException({
          code: 'STATUS_IN_USE',
          message: 'Este status tem chamados: a categoria não pode mudar.',
          fields: [{ field: 'category', message: 'Status com chamados não muda de categoria.' }],
        });
      }
      await this.assertNotInFlow(id, 'mudar a categoria');
      await this.assertNotLastOfCategory(status, 'mudar a categoria');
    }
    if (input.active === false && status.active) {
      await this.assertNotInFlow(id, 'desativar');
      await this.assertNotLastOfCategory(status, 'desativar');
    }
    const updated = await this.prisma.ticketStatus.update({ where: { id }, data: input });
    await this.record(actorId, 'ticketStatus.updated', id, ip, { ...input });
    return updated;
  }

  async remove(actorId: string, id: string, ip?: string): Promise<void> {
    const status = await this.find(id);
    if (status.system) {
      throw new UnprocessableEntityException({
        code: 'STATUS_SYSTEM',
        message: 'O status inicial "Aberto" não pode ser excluído.',
      });
    }
    if ((await this.prisma.ticket.count({ where: { statusId: id } })) > 0) {
      throw new UnprocessableEntityException({
        code: 'STATUS_IN_USE',
        message: 'Este status tem chamados. Desative-o em vez de excluir.',
      });
    }
    await this.assertNotInFlow(id, 'excluir');
    await this.assertNotLastOfCategory(status, 'excluir');
    await this.prisma.ticketStatus.delete({ where: { id } });
    await this.record(actorId, 'ticketStatus.deleted', id, ip, { name: status.name });
  }

  private async find(id: string): Promise<TicketStatus> {
    const status = await this.prisma.ticketStatus.findUnique({ where: { id } });
    if (!status) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return status;
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.ticketStatus.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
    });
    if (other) {
      throw new ConflictException({
        code: 'NAME_TAKEN',
        message: NAME_TAKEN,
        fields: [{ field: 'name', message: NAME_TAKEN }],
      });
    }
  }

  private async assertNotInFlow(id: string, action: string): Promise<void> {
    if ((await this.flow.referencedStatusIds()).includes(id)) {
      throw new UnprocessableEntityException({
        code: 'STATUS_IN_FLOW',
        message: `Este status é usado nas etapas automáticas. Troque a etapa antes de ${action}.`,
      });
    }
  }

  /** As ações automáticas precisam de ao menos um status ativo em cada categoria. */
  private async assertNotLastOfCategory(status: TicketStatus, action: string): Promise<void> {
    const others = await this.prisma.ticketStatus.count({
      where: { category: status.category, active: true, NOT: { id: status.id } },
    });
    if (status.active && others === 0) {
      throw new UnprocessableEntityException({
        code: 'STATUS_LAST_OF_CATEGORY',
        message: `É o único status ativo desta etapa do fluxo; não é possível ${action}.`,
      });
    }
  }

  private record(
    actorId: string,
    action: string,
    id: string,
    ip: string | undefined,
    summary: Record<string, string | number | boolean | undefined>,
  ) {
    return this.audit.record({
      actorId,
      actorType: 'USER',
      action,
      entity: 'TicketStatus',
      entityId: id,
      ip,
      summary: JSON.parse(JSON.stringify(summary)),
    });
  }
}
