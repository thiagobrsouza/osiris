import { Global, Module } from '@nestjs/common';
import { MailProbe } from './mail-probe';
import { MailSettingsController } from './mail-settings.controller';
import { MailSettingsService } from './mail-settings.service';
import { SettingsService } from './settings.service';

@Global()
@Module({
  controllers: [MailSettingsController],
  providers: [SettingsService, MailSettingsService, MailProbe],
  exports: [SettingsService, MailSettingsService],
})
export class SettingsModule {}
