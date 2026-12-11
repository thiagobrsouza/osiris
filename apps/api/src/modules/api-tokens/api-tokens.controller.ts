import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import { createApiTokenSchema, type CreateApiTokenInput } from './api-tokens.schemas';
import { ApiTokensService } from './api-tokens.service';

/** H21: gestão de tokens de API (só admin). */
@ApiTags('api-tokens')
@Controller('v1/api-tokens')
@RequirePermission('apiTokens:manage')
export class ApiTokensController {
  constructor(private readonly tokens: ApiTokensService) {}

  @Get()
  list() {
    return this.tokens.list();
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createApiTokenSchema)) body: CreateApiTokenInput,
    @Req() req: Request,
  ) {
    return this.tokens.create(auth.user, body, req.ip);
  }

  @Post(':id/revoke')
  revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
  ) {
    return this.tokens.revoke(auth.user, id, req.ip);
  }
}
