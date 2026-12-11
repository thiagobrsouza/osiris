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
import { z } from 'zod';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  catalogItemSchema,
  modelSchema,
  updateCatalogItemSchema,
  updateModelSchema,
  type CatalogItemInput,
  type ModelInput,
  type UpdateCatalogItemInput,
  type UpdateModelInput,
} from './catalog.schemas';
import { CatalogService, type CatalogKind } from './catalog.service';

const uuid = new ParseUUIDPipe();
const kindPipe = new ZodPipe(
  z
    .enum(['types', 'manufacturers'])
    .transform((v): CatalogKind => (v === 'types' ? 'type' : 'manufacturer')),
);
const modelFilter = z
  .object({ manufacturerId: z.uuid().optional(), typeId: z.uuid().optional() })
  .strict();

/** H22: catálogo (internos consultam e cadastram; só gerente/admin excluem). */
@ApiTags('catalog')
@Controller('v1/catalog')
@RequirePermission('inventory:write')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('models')
  listModels(@Query(new ZodPipe(modelFilter)) filter: z.infer<typeof modelFilter>) {
    return this.catalog.listModels(filter);
  }

  @Post('models')
  createModel(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(modelSchema)) body: ModelInput,
    @Req() req: Request,
  ) {
    return this.catalog.createModel(auth.user, body, req.ip);
  }

  @Patch('models/:id')
  updateModel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateModelSchema)) body: UpdateModelInput,
    @Req() req: Request,
  ) {
    return this.catalog.updateModel(auth.user, id, body, req.ip);
  }

  @Delete('models/:id')
  @HttpCode(204)
  @RequirePermission('inventory:delete')
  removeModel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Req() req: Request,
  ) {
    return this.catalog.removeModel(auth.user, id, req.ip);
  }

  @Get(':kind')
  list(@Param('kind', kindPipe) kind: CatalogKind) {
    return this.catalog.listItems(kind);
  }

  @Post(':kind')
  create(
    @CurrentAuth() auth: AuthContext,
    @Param('kind', kindPipe) kind: CatalogKind,
    @Body(new ZodPipe(catalogItemSchema)) body: CatalogItemInput,
    @Req() req: Request,
  ) {
    return this.catalog.createItem(auth.user, kind, body, req.ip);
  }

  @Patch(':kind/:id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('kind', kindPipe) kind: CatalogKind,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateCatalogItemSchema)) body: UpdateCatalogItemInput,
    @Req() req: Request,
  ) {
    return this.catalog.updateItem(auth.user, kind, id, body, req.ip);
  }

  @Delete(':kind/:id')
  @HttpCode(204)
  @RequirePermission('inventory:delete')
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('kind', kindPipe) kind: CatalogKind,
    @Param('id', uuid) id: string,
    @Req() req: Request,
  ) {
    return this.catalog.removeItem(auth.user, kind, id, req.ip);
  }
}
