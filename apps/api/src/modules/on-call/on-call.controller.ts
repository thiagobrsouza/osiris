import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
  type ListShiftsInput,
  listShiftsSchema,
  type ShiftInput,
  shiftSchema,
} from './on-call.schemas';
import { OnCallService } from './on-call.service';

const uuid = new ParseUUIDPipe();

@ApiTags('Plantão')
@Controller('v1/on-call')
export class OnCallController {
  constructor(private readonly onCall: OnCallService) {}

  @Get()
  @RequirePermission('oncall:read')
  list(@Query(new ZodPipe(listShiftsSchema)) query: ListShiftsInput) {
    return this.onCall.list(query);
  }

  @Get('member-options')
  @RequirePermission('oncall:manage')
  memberOptions() {
    return this.onCall.memberOptions();
  }

  @Post()
  @RequirePermission('oncall:manage')
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(shiftSchema)) body: ShiftInput,
    @Req() req: Request,
  ) {
    return this.onCall.create(auth.user, body, req.ip);
  }

  @Put(':id')
  @RequirePermission('oncall:manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(shiftSchema)) body: ShiftInput,
    @Req() req: Request,
  ) {
    return this.onCall.update(auth.user, id, body, req.ip);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('oncall:manage')
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuid) id: string, @Req() req: Request) {
    return this.onCall.remove(auth.user, id, req.ip);
  }
}
