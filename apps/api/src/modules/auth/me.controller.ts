import { Body, Controller, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthContext, AuthUser } from '../../common/auth/auth.types';
import { AllowMfaSetup, CurrentAuth } from '../../common/auth/decorators';
import { AUTH_THROTTLE } from '../../common/http/throttle';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  changePasswordSchema,
  mfaCodeSchema,
  mfaDisableSchema,
  updateMeSchema,
  type ChangePasswordInput,
  type MfaCodeInput,
  type MfaDisableInput,
  type UpdateMeInput,
} from './auth.schemas';
import { MeService } from './me.service';
import { MfaService } from './mfa.service';

@ApiTags('me')
@Controller('v1/me')
export class MeController {
  constructor(
    private readonly me: MeService,
    private readonly mfa: MfaService,
  ) {}

  @Patch()
  async update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(updateMeSchema)) body: UpdateMeInput,
    @Req() req: Request,
  ): Promise<{ user: AuthUser }> {
    return { user: await this.me.update(auth.user, body, req.ip) };
  }

  @Post('password')
  @HttpCode(204)
  @Throttle(AUTH_THROTTLE)
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: Request,
  ): Promise<void> {
    await this.me.changePassword(
      auth.user,
      auth.session.id,
      body.currentPassword,
      body.newPassword,
      req.ip,
    );
  }

  /** H04: inicia a configuração (QR code). Permitido mesmo com MFA obrigatório pendente. */
  @AllowMfaSetup()
  @Post('mfa/setup')
  @HttpCode(200)
  setupMfa(@CurrentAuth() auth: AuthContext) {
    return this.mfa.setup(auth.user);
  }

  @AllowMfaSetup()
  @Post('mfa/enable')
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  enableMfa(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(mfaCodeSchema)) body: MfaCodeInput,
    @Req() req: Request,
  ): Promise<{ recoveryCodes: string[] }> {
    return this.mfa.enable(auth.user, body.code, req.ip);
  }

  @Post('mfa/disable')
  @HttpCode(204)
  @Throttle(AUTH_THROTTLE)
  async disableMfa(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(mfaDisableSchema)) body: MfaDisableInput,
    @Req() req: Request,
  ): Promise<void> {
    await this.mfa.disable(auth.user, body.password, body.code, req.ip);
  }
}
