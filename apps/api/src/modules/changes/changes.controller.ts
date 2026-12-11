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
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth, Public } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { AUTH_THROTTLE } from '../../common/http/throttle';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  createChangeSchema,
  decisionSchema,
  listChangesSchema,
  noteSchema,
  requestApprovalSchema,
  ticketIdsSchema,
  tokenDecisionSchema,
  tokenSchema,
  updateChangeSchema,
  type CreateChangeInput,
  type DecisionInput,
  type ListChangesInput,
  type NoteInput,
  type TokenDecisionInput,
  type UpdateChangeInput,
} from './changes.schemas';
import { ChangesService } from './changes.service';

const uuid = new ParseUUIDPipe();

/** H27: GMUDs da equipe interna. */
@ApiTags('changes')
@Controller('v1/changes')
@RequirePermission('changes:write')
export class ChangesController {
  constructor(private readonly changes: ChangesService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listChangesSchema)) filter: ListChangesInput,
  ) {
    return this.changes.list(auth.user, filter);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.changes.get(auth.user, id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createChangeSchema)) body: CreateChangeInput,
    @Req() req: Request,
  ) {
    return this.changes.create(auth.user, body, req.ip);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateChangeSchema)) body: UpdateChangeInput,
    @Req() req: Request,
  ) {
    return this.changes.update(auth.user, id, body, req.ip);
  }

  @Post(':id/request-approval')
  @HttpCode(200)
  requestApproval(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(requestApprovalSchema)) body: { approverId: string },
    @Req() req: Request,
  ) {
    return this.changes.requestApproval(auth.user, id, body.approverId, req.ip);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(noteSchema)) body: NoteInput,
    @Req() req: Request,
  ) {
    return this.changes.registerApproval(auth.user, id, body, req.ip);
  }

  @Post(':id/execute')
  @HttpCode(200)
  execute(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(noteSchema)) body: NoteInput,
    @Req() req: Request,
  ) {
    return this.changes.execute(auth.user, id, body, req.ip);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(noteSchema)) body: NoteInput,
    @Req() req: Request,
  ) {
    return this.changes.cancel(auth.user, id, body, req.ip);
  }

  @Post(':id/tickets')
  @HttpCode(200)
  linkTickets(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(ticketIdsSchema)) body: { ticketIds: string[] },
    @Req() req: Request,
  ) {
    return this.changes.linkTickets(auth.user, id, body.ticketIds, req.ip);
  }

  @Delete(':id/tickets/:ticketId')
  unlinkTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Param('ticketId', uuid) ticketId: string,
    @Req() req: Request,
  ) {
    return this.changes.unlinkTicket(auth.user, id, ticketId, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('changes:delete')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.changes.remove(auth.user, id, req.ip);
  }
}

/** H27: aprovações pendentes do requisitante no portal. */
@ApiTags('portal')
@Controller('v1/portal/changes')
@RequirePermission('portal:use')
export class PortalChangesController {
  constructor(private readonly changes: ChangesService) {}

  @Get()
  pending(@CurrentAuth() auth: AuthContext) {
    return this.changes.pendingFor(auth.user);
  }

  @Post(':id/decision')
  @HttpCode(204)
  decide(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(decisionSchema)) body: DecisionInput,
  ) {
    return this.changes.decideAsRequester(auth.user, id, body);
  }
}

/** H27: aprovação pelo link do e-mail (sem sessão; o token de uso único é a credencial). */
@ApiTags('changes')
@Controller('v1/change-approval')
@Public()
@Throttle(AUTH_THROTTLE)
export class ChangeApprovalController {
  constructor(private readonly changes: ChangesService) {}

  @Post('check')
  @HttpCode(200)
  check(@Body(new ZodPipe(tokenSchema)) body: { token: string }) {
    return this.changes.checkToken(body.token);
  }

  @Post('decision')
  @HttpCode(204)
  decide(@Body(new ZodPipe(tokenDecisionSchema)) body: TokenDecisionInput) {
    return this.changes.decideByToken(body.token, body);
  }
}
