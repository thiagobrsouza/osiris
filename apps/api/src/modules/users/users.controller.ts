import {
  Controller,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  assertInScope,
  ClientScopeService,
  NOT_FOUND_MESSAGE,
} from '../../common/auth/client-scope';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { can } from '../../common/auth/permissions';
import { PrismaService } from '../../prisma/prisma.service';
import { InviteService } from './invite.service';

@ApiTags('users')
@Controller('v1/users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invites: InviteService,
    private readonly scopes: ClientScopeService,
  ) {}

  /**
   * H03: reenviar convite (o link anterior deixa de valer).
   * Usuário interno: só admin. Requisitante: analista+ com o cliente no escopo.
   */
  @Post(':id/invite')
  @HttpCode(204)
  @RequirePermission('requesters:manage')
  async resendInvite(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    const notFound = new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    if (!user) throw notFound;
    if (user.role === 'REQUESTER') {
      assertInScope(await this.scopes.forUser(auth.user), user.clientId);
    } else if (!can(auth.user.role, 'users:manage')) {
      throw notFound; // gerente/analista não enxergam usuários internos
    }
    await this.invites.send(user, auth.user.id, req.ip);
  }
}
