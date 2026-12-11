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
  createAssetSchema,
  listAssetsSchema,
  updateAssetSchema,
  type CreateAssetInput,
  type ListAssetsInput,
  type UpdateAssetInput,
} from './assets.schemas';
import { AssetsService } from './assets.service';
import { TokenScope } from '../../common/auth/api-token-scope';

const uuid = new ParseUUIDPipe();

@ApiTags('assets')
@TokenScope('read')
@Controller('v1/assets')
@RequirePermission('inventory:write')
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listAssetsSchema)) filter: ListAssetsInput,
  ) {
    return this.assets.list(auth.user, filter);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.assets.get(auth.user, id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createAssetSchema)) body: CreateAssetInput,
    @Req() req: Request,
  ) {
    return this.assets.create(auth.user, body, req.ip);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateAssetSchema)) body: UpdateAssetInput,
    @Req() req: Request,
  ) {
    return this.assets.update(auth.user, id, body, req.ip);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.assets.setArchived(auth.user, id, true, req.ip);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  unarchive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.assets.setArchived(auth.user, id, false, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('inventory:delete')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.assets.remove(auth.user, id, req.ip);
  }
}
