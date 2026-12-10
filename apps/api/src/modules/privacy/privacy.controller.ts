import { Controller, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { PrivacyService } from './privacy.service';

@ApiTags('privacy')
@Controller('v1/users')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  /** H08: só admin. Irreversível (a tela exige digitar a confirmação). */
  @Post(':id/anonymize')
  @HttpCode(200)
  @RequirePermission('privacy:anonymize')
  anonymize(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
  ) {
    return this.privacy.anonymize(auth.user.id, id, req.ip);
  }
}
