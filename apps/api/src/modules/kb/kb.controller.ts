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
  createArticleSchema,
  listArticlesSchema,
  updateArticleSchema,
  type CreateArticleInput,
  type ListArticlesInput,
  type UpdateArticleInput,
} from './kb.schemas';
import { KbService } from './kb.service';

const uuid = new ParseUUIDPipe();

/** H26: base de conhecimento (usuários internos; só gerente/admin excluem). */
@ApiTags('kb')
@Controller('v1/kb')
@RequirePermission('kb:write')
export class KbController {
  constructor(private readonly kb: KbService) {}

  @Get()
  list(@Query(new ZodPipe(listArticlesSchema)) filter: ListArticlesInput) {
    return this.kb.list(filter);
  }

  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.kb.get(id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createArticleSchema)) body: CreateArticleInput,
    @Req() req: Request,
  ) {
    return this.kb.create(auth.user, body, req.ip);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateArticleSchema)) body: UpdateArticleInput,
    @Req() req: Request,
  ) {
    return this.kb.update(auth.user, id, body, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('kb:delete')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.kb.remove(auth.user, id, req.ip);
  }
}
