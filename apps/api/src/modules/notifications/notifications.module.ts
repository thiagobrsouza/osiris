import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { Mailer, MemoryMailer, SmtpMailer } from './mailer';

/** MAIL_TRANSPORT=memory (testes) guarda as mensagens; smtp (padrão) envia de verdade. */
@Global()
@Module({
  providers: [
    {
      provide: Mailer,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.MAIL_TRANSPORT === 'memory' ? new MemoryMailer() : new SmtpMailer(config),
    },
  ],
  exports: [Mailer],
})
export class NotificationsModule {}
