import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  parseSecuritySettings,
  SECURITY_SETTING_KEY,
  type SecuritySettings,
} from './security-settings';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSecurity(): Promise<SecuritySettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: SECURITY_SETTING_KEY } });
    return parseSecuritySettings(row?.value);
  }
}
