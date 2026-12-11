import { Body, Controller, Get, HttpCode, Post, Put, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import { alertSettingsSchema, type AlertSettings } from './alert-settings';
import { imapInputSchema, smtpInputSchema, type ImapInput, type SmtpInput } from './mail-settings';
import { MailSettingsService } from './mail-settings.service';

/** H20/H25: tela "Definições de alerta" (admin e gerente). */
@ApiTags('settings')
@Controller('v1/settings')
@RequirePermission('settings:system')
export class MailSettingsController {
  constructor(private readonly mail: MailSettingsService) {}

  @Get('mail')
  view() {
    return this.mail.view();
  }

  @Put('mail/smtp')
  updateSmtp(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(smtpInputSchema)) body: SmtpInput,
    @Req() req: Request,
  ) {
    return this.mail.updateSmtp(auth.user.id, body, req.ip);
  }

  @Post('mail/smtp/test')
  @HttpCode(200)
  testSmtp(@Body(new ZodPipe(smtpInputSchema)) body: SmtpInput) {
    return this.mail.testSmtp(body);
  }

  @Put('mail/imap')
  updateImap(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(imapInputSchema)) body: ImapInput,
    @Req() req: Request,
  ) {
    return this.mail.updateImap(auth.user.id, body, req.ip);
  }

  @Post('mail/imap/test')
  @HttpCode(200)
  testImap(@Body(new ZodPipe(imapInputSchema)) body: ImapInput) {
    return this.mail.testImap(body);
  }

  @Get('alerts')
  alerts() {
    return this.mail.getAlerts();
  }

  @Put('alerts')
  updateAlerts(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(alertSettingsSchema)) body: AlertSettings,
    @Req() req: Request,
  ) {
    return this.mail.updateAlerts(auth.user.id, body, req.ip);
  }
}
