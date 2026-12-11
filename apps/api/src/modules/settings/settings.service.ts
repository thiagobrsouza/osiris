import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  parseSecuritySettings,
  SECURITY_SETTING_KEY,
  type SecuritySettings,
} from './security-settings';
import {
  parseTicketFlowSettings,
  TICKET_FLOW_SETTING_KEY,
  type TicketFlowSettings,
} from './ticket-flow-settings';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSecurity(): Promise<SecuritySettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: SECURITY_SETTING_KEY } });
    return parseSecuritySettings(row?.value);
  }

  async getTicketFlow(): Promise<TicketFlowSettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: TICKET_FLOW_SETTING_KEY } });
    return parseTicketFlowSettings(row?.value);
  }
}
