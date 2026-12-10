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
  createRequesterSchema,
  listRequestersSchema,
  updateRequesterSchema,
  type CreateRequesterInput,
  type ListRequestersInput,
  type UpdateRequesterInput,
} from './requesters.schemas';
import { RequestersService } from './requesters.service';

const uuid = new ParseUUIDPipe();

/** H07. Reenviar convite: POST /v1/users/:id/invite (mesma regra de escopo). */
@ApiTags('requesters')
@Controller('v1')
export class RequestersController {
  constructor(private readonly requesters: RequestersService) {}

  @Get('clients/:clientId/requesters')
  @RequirePermission('requesters:manage')
  list(
    @CurrentAuth() auth: AuthContext,
    @Param('clientId', uuid) clientId: string,
    @Query(new ZodPipe(listRequestersSchema)) filter: ListRequestersInput,
  ) {
    return this.requesters.list(auth.user, clientId, filter);
  }

  @Post('clients/:clientId/requesters')
  @RequirePermission('requesters:manage')
  create(
    @CurrentAuth() auth: AuthContext,
    @Param('clientId', uuid) clientId: string,
    @Body(new ZodPipe(createRequesterSchema)) body: CreateRequesterInput,
    @Req() req: Request,
  ) {
    return this.requesters.create(auth.user, clientId, body, req.ip);
  }

  @Get('requesters/:id')
  @RequirePermission('requesters:manage')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.requesters.get(auth.user, id);
  }

  @Patch('requesters/:id')
  @RequirePermission('requesters:manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateRequesterSchema)) body: UpdateRequesterInput,
    @Req() req: Request,
  ) {
    return this.requesters.update(auth.user, id, body, req.ip);
  }

  @Delete('requesters/:id')
  @HttpCode(204)
  @RequirePermission('requesters:delete')
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.requesters.remove(auth.user, id, req.ip);
  }
}
