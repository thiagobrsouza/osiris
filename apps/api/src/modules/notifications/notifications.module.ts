import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { MailSettingsService } from '../settings/mail-settings.service';
import { Mailer, MemoryMailer, SmtpMailer } from './mailer';

/** MAIL_TRANSPORT=memory (testes) guarda as mensagens; smtp (padrão) envia de verdade. */
@Global()
@Module({
  providers: [
    {
      provide: Mailer,
      inject: [APP_CONFIG, MailSettingsService],
      useFactory: (config: AppConfig, settings: MailSettingsService) =>
        config.MAIL_TRANSPORT === 'memory' ? new MemoryMailer() : new SmtpMailer(settings),
    },
  ],
  exports: [Mailer],
})
export class NotificationsModule {}
