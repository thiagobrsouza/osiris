import { Body, Controller, Get, Put, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  SECURITY_SETTING_KEY,
  securityInputSchema,
  type SecuritySettings,
} from './security-settings';
import { SettingsService } from './settings.service';

/** H20: política de senha, tempo de sessão e bloqueio de login (só admin). */
@ApiTags('settings')
@Controller('v1/settings/security')
@RequirePermission('settings:security')
export class SecuritySettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  get(): Promise<SecuritySettings> {
    return this.settings.getSecurity();
  }

  @Put()
  async update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(securityInputSchema)) body: SecuritySettings,
    @Req() req: Request,
  ): Promise<SecuritySettings> {
    const before = await this.settings.getSecurity();
    await this.prisma.setting.upsert({
      where: { key: SECURITY_SETTING_KEY },
      create: { key: SECURITY_SETTING_KEY, value: body },
      update: { value: body },
    });
    const labels: Record<keyof SecuritySettings, string> = {
      passwordMinLength: 'senha mínima',
      sessionIdleMinutes: 'sessão',
      maxLoginAttempts: 'tentativas',
      lockMinutes: 'bloqueio',
    };
    const changed = (Object.keys(labels) as Array<keyof SecuritySettings>)
      .filter((k) => before[k] !== body[k])
      .map((k) => `${labels[k]} ${before[k]} → ${body[k]}`);
    await this.audit.record({
      actorId: auth.user.id,
      action: 'settings.security.updated',
      entity: 'setting',
      entityId: null,
      summary: changed.length ? `Segurança: ${changed.join(', ')}` : 'Segurança salva sem mudanças',
      ip: req.ip,
    });
    return body;
  }
}
