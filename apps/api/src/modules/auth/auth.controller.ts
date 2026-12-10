import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AllowMfaPending, AllowMfaSetup, CurrentAuth, Public } from '../../common/auth/decorators';
import type { AuthContext, AuthUser } from '../../common/auth/auth.types';
import { permissionsFor, type Permission } from '../../common/auth/permissions';
import { clearSessionCookies, setSessionCookies } from '../../common/auth/cookies';
import { ZodPipe } from '../../common/http/zod-pipe';
import { AUTH_THROTTLE } from '../../common/http/throttle';
import { InviteService } from './invite.service';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService, toAuthUser } from './session.service';
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  mfaVerifySchema,
  type MfaVerifyInput,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  inviteTokenSchema,
  loginSchema,
  type AcceptInviteInput,
  type InviteTokenInput,
  type LoginInput,
} from './auth.schemas';

export function requestInfo(req: Request) {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}

@ApiTags('auth')
@Controller('v1/auth')
@Throttle(AUTH_THROTTLE)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly invites: InviteService,
    private readonly sessions: SessionService,
    private readonly passwordReset: PasswordResetService,
    private readonly mfa: MfaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: AuthUser } | { mfaRequired: true }> {
    const result = await this.auth.login(body.email, body.password, requestInfo(req));
    setSessionCookies(res, result.sessionToken, this.config);
    return result.mfaRequired ? { mfaRequired: true } : { user: result.user };
  }

  @AllowMfaPending()
  @AllowMfaSetup()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(auth.session.id, auth.user.id, req.ip);
    clearSessionCookies(res, this.config);
  }

  @AllowMfaSetup()
  @Get('me')
  me(@CurrentAuth() auth: AuthContext): { user: AuthUser; permissions: Permission[] } {
    return { user: auth.user, permissions: permissionsFor(auth.user.role) };
  }

  /** H03: a tela de ativação consulta o link antes de mostrar o formulário. */
  @Public()
  @Post('invite/check')
  @HttpCode(200)
  checkInvite(@Body(new ZodPipe(inviteTokenSchema)) body: InviteTokenInput) {
    return this.invites.check(body.token);
  }

  /** H03: define a senha, ativa a conta e já entra no sistema. */
  @Public()
  @Post('invite/accept')
  @HttpCode(200)
  async acceptInvite(
    @Body(new ZodPipe(acceptInviteSchema)) body: AcceptInviteInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: AuthUser }> {
    const user = await this.invites.accept(body.token, body.password, req.ip);
    const session = await this.sessions.create(user.id, { mfaPending: false, ...requestInfo(req) });
    setSessionCookies(res, session.token, this.config);
    return { user: toAuthUser(user) };
  }

  /** H02: sempre 202, exista ou não o e-mail. */
  @Public()
  @Post('password/forgot')
  @HttpCode(202)
  async forgotPassword(
    @Body(new ZodPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    await this.passwordReset.request(body.email, req.ip);
    return {
      message: 'Se o e-mail estiver cadastrado, você vai receber um código para redefinir a senha.',
    };
  }

  /** H02: código + nova senha; revoga todas as sessões. */
  @Public()
  @Post('password/reset')
  @HttpCode(204)
  async resetPassword(
    @Body(new ZodPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: Request,
  ): Promise<void> {
    await this.passwordReset.reset(body.email, body.code, body.newPassword, req.ip);
  }

  /** H04: segunda etapa do login (código do app ou de recuperação). */
  @AllowMfaPending()
  @Post('mfa/verify')
  @HttpCode(200)
  async verifyMfa(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(mfaVerifySchema)) body: MfaVerifyInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: AuthUser }> {
    try {
      return { user: await this.mfa.verifyLogin(auth.session.id, auth.user.id, body, req.ip) };
    } catch (error) {
      // Tentativa cancelada: limpa os cookies junto com a sessão revogada.
      if ((error as { response?: { code?: string } }).response?.code === 'MFA_ATTEMPTS_EXCEEDED') {
        clearSessionCookies(res, this.config);
      }
      throw error;
    }
  }
}
