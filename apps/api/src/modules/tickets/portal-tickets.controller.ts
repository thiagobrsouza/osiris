import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  portalCreateTicketSchema,
  portalListTicketsSchema,
  reopenSchema,
  replySchema,
  type PortalCreateTicketInput,
  type PortalListTicketsInput,
  type ReopenInput,
  type ReplyInput,
} from './portal-tickets.schemas';
import { PortalTicketsService } from './portal-tickets.service';

const uuid = new ParseUUIDPipe();

/** H09–H12: portal do requisitante. */
@ApiTags('portal')
@Controller('v1/portal/tickets')
@RequirePermission('portal:use')
export class PortalTicketsController {
  constructor(private readonly tickets: PortalTicketsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(portalListTicketsSchema)) filter: PortalListTicketsInput,
  ) {
    return this.tickets.list(auth.user, filter);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(portalCreateTicketSchema)) body: PortalCreateTicketInput,
  ) {
    return this.tickets.create(auth.user, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.tickets.get(auth.user, id);
  }

  @Post(':id/replies')
  @HttpCode(201)
  reply(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(replySchema)) body: ReplyInput,
  ) {
    return this.tickets.reply(auth.user, id, body);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.tickets.close(auth.user, id);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(reopenSchema)) body: ReopenInput,
  ) {
    return this.tickets.reopen(auth.user, id, body);
  }
}
