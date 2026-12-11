import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  assigneeOptionsSchema,
  createTicketSchema,
  listTicketsSchema,
  ticketEventSchema,
  updateTicketSchema,
  type AssigneeOptionsInput,
  type CreateTicketInput,
  type ListTicketsInput,
  type TicketEventInput,
  type UpdateTicketInput,
} from './tickets.schemas';
import { TicketsService } from './tickets.service';
import { TokenScope } from '../../common/auth/api-token-scope';

const uuid = new ParseUUIDPipe();

/** H14–H15: fila e atendimento (usuários internos). */
@ApiTags('tickets')
@TokenScope('read')
@Controller('v1')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get('ticket-statuses')
  @RequirePermission('tickets:manage')
  statuses() {
    return this.tickets.statusOptions();
  }

  @Get('tickets')
  @RequirePermission('tickets:manage')
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listTicketsSchema)) filter: ListTicketsInput,
  ) {
    return this.tickets.list(auth.user, filter);
  }

  @Get('tickets/assignee-options')
  @RequirePermission('tickets:manage')
  assigneeOptions(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(assigneeOptionsSchema)) query: AssigneeOptionsInput,
  ) {
    return this.tickets.assigneeOptions(auth.user, query);
  }

  @Post('tickets')
  @TokenScope('tickets:write')
  @RequirePermission('tickets:manage')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createTicketSchema)) body: CreateTicketInput,
  ) {
    return this.tickets.create(auth.user, body);
  }

  @Get('tickets/:id')
  @RequirePermission('tickets:manage')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.tickets.get(auth.user, id);
  }

  @Patch('tickets/:id')
  @TokenScope('tickets:write')
  @RequirePermission('tickets:manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateTicketSchema)) body: UpdateTicketInput,
  ) {
    return this.tickets.update(auth.user, id, body);
  }

  @Post('tickets/:id/events')
  @TokenScope('tickets:write')
  @RequirePermission('tickets:manage')
  addEvent(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(ticketEventSchema)) body: TicketEventInput,
  ) {
    return this.tickets.addEvent(auth.user, id, body);
  }

  @Delete('tickets/:id')
  @HttpCode(204)
  @RequirePermission('tickets:delete')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.tickets.remove(auth.user, id, req.ip);
  }
}
