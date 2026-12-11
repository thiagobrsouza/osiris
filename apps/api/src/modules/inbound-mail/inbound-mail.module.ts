import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { TicketsModule } from '../tickets/tickets.module';
import { InboundMailService } from './inbound-mail.service';
import { MailSettingsService } from '../settings/mail-settings.service';
import { ImapMailbox, Mailbox, MemoryMailbox } from './mailbox';

/** MAIL_TRANSPORT=memory (testes) usa a caixa em memória; sem IMAP (tela ou .env), recebimento desativado. */
@Module({
  imports: [TicketsModule],
  providers: [
    {
      provide: Mailbox,
      inject: [APP_CONFIG, MailSettingsService],
      useFactory: (config: AppConfig, settings: MailSettingsService) =>
        config.MAIL_TRANSPORT === 'memory' ? new MemoryMailbox() : new ImapMailbox(settings),
    },
    InboundMailService,
  ],
  exports: [InboundMailService],
})
export class InboundMailModule {}
