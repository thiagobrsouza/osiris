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
  Put,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  ticketFlowSettingsSchema,
  type TicketFlowSettings,
} from '../settings/ticket-flow-settings';
import { TicketFlowService } from './ticket-flow.service';
import { TicketStatusAdminService } from './ticket-status-admin.service';
import {
  createTicketStatusSchema,
  updateTicketStatusSchema,
  type CreateTicketStatusInput,
  type UpdateTicketStatusInput,
} from './ticket-statuses.schemas';

const uuid = new ParseUUIDPipe();

/** H18: Configurações › Definições de tickets (admin e gerente). */
@ApiTags('settings')
@Controller('v1/settings')
@RequirePermission('settings:system')
export class TicketSettingsController {
  constructor(
    private readonly flow: TicketFlowService,
    private readonly statuses: TicketStatusAdminService,
  ) {}

  @Get('ticket-flow')
  getFlow() {
    return this.flow.get();
  }

  @Put('ticket-flow')
  updateFlow(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(ticketFlowSettingsSchema)) body: TicketFlowSettings,
    @Req() req: Request,
  ) {
    return this.flow.update(auth.user.id, body, req.ip);
  }

  @Get('ticket-statuses')
  listStatuses() {
    return this.statuses.list();
  }

  @Post('ticket-statuses')
  createStatus(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createTicketStatusSchema)) body: CreateTicketStatusInput,
    @Req() req: Request,
  ) {
    return this.statuses.create(auth.user.id, body, req.ip);
  }

  @Patch('ticket-statuses/:id')
  updateStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateTicketStatusSchema)) body: UpdateTicketStatusInput,
    @Req() req: Request,
  ) {
    return this.statuses.update(auth.user.id, id, body, req.ip);
  }

  @Delete('ticket-statuses/:id')
  @HttpCode(204)
  removeStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Req() req: Request,
  ) {
    return this.statuses.remove(auth.user.id, id, req.ip);
  }
}
