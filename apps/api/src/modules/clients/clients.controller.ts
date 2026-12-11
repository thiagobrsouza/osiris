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
  createClientSchema,
  listClientsSchema,
  updateClientSchema,
  type CreateClientInput,
  type ListClientsInput,
  type UpdateClientInput,
} from './clients.schemas';
import { ClientsService } from './clients.service';
import { TokenScope } from '../../common/auth/api-token-scope';

const uuid = new ParseUUIDPipe();

@ApiTags('clients')
@TokenScope('read')
@Controller('v1/clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @RequirePermission('clients:read')
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listClientsSchema)) filter: ListClientsInput,
  ) {
    return this.clients.list(auth.user, filter);
  }

  @Get(':id')
  @RequirePermission('clients:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.clients.get(auth.user, id);
  }

  @Post()
  @RequirePermission('clients:write')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createClientSchema)) body: CreateClientInput,
    @Req() req: Request,
  ) {
    return this.clients.create(auth.user, body, req.ip);
  }

  @Patch(':id')
  @RequirePermission('clients:write')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateClientSchema)) body: UpdateClientInput,
    @Req() req: Request,
  ) {
    return this.clients.update(auth.user, id, body, req.ip);
  }

  /** H06: arquivar (vai para a aba "Arquivados"). */
  @Post(':id/archive')
  @HttpCode(200)
  @RequirePermission('clients:write')
  archive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.clients.setArchived(auth.user, id, true, req.ip);
  }

  @Delete(':id/archive')
  @RequirePermission('clients:write')
  unarchive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.clients.setArchived(auth.user, id, false, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('clients:delete')
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.clients.remove(auth.user, id, req.ip);
  }
}
