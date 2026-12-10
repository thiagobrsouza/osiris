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
import { MfaService } from '../auth/mfa.service';
import { InviteService } from '../auth/invite.service';

@ApiTags('users')
@Controller('v1/users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invites: InviteService,
    private readonly scopes: ClientScopeService,
    private readonly mfa: MfaService,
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

  /** H04: admin redefine o MFA de um usuário interno (auditado; sessões do usuário encerradas). */
  @Post(':id/mfa/reset')
  @HttpCode(204)
  @RequirePermission('users:manage')
  async resetMfa(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.role === 'REQUESTER') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    }
    await this.mfa.resetByAdmin(user.id, auth.user.id, req.ip);
  }
}
