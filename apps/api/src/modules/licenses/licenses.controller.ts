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
  assignSchema,
  createLicenseSchema,
  listLicensesSchema,
  updateLicenseSchema,
  type AssignInput,
  type CreateLicenseInput,
  type ListLicensesInput,
  type UpdateLicenseInput,
} from './licenses.schemas';
import { LicensesService } from './licenses.service';
import { TokenScope } from '../../common/auth/api-token-scope';

const uuid = new ParseUUIDPipe();

@ApiTags('licenses')
@TokenScope('read')
@Controller('v1/licenses')
@RequirePermission('inventory:write')
export class LicensesController {
  constructor(private readonly licenses: LicensesService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listLicensesSchema)) filter: ListLicensesInput,
  ) {
    return this.licenses.list(auth.user, filter);
  }

  /** H24: associação em lote (licenças × ativos). */
  @Post('assign')
  @HttpCode(200)
  assign(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(assignSchema)) body: AssignInput,
    @Req() req: Request,
  ) {
    return this.licenses.assign(auth.user, body, req.ip);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string) {
    return this.licenses.get(auth.user, id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createLicenseSchema)) body: CreateLicenseInput,
    @Req() req: Request,
  ) {
    return this.licenses.create(auth.user, body, req.ip);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateLicenseSchema)) body: UpdateLicenseInput,
    @Req() req: Request,
  ) {
    return this.licenses.update(auth.user, id, body, req.ip);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.licenses.setArchived(auth.user, id, true, req.ip);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  unarchive(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.licenses.setArchived(auth.user, id, false, req.ip);
  }

  @Delete(':id/assets/:assetId')
  unassign(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Param('assetId', uuid) assetId: string,
    @Req() req: Request,
  ) {
    return this.licenses.unassign(auth.user, id, assetId, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('inventory:delete')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.licenses.remove(auth.user, id, req.ip);
  }
}
