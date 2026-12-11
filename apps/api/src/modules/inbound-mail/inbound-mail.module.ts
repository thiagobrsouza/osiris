import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { TicketsModule } from '../tickets/tickets.module';
import { InboundMailService } from './inbound-mail.service';
import { DisabledMailbox, ImapMailbox, Mailbox, MemoryMailbox } from './mailbox';

/** MAIL_TRANSPORT=memory (testes) usa a caixa em memória; sem IMAP_HOST, recebimento desativado. */
@Module({
  imports: [TicketsModule],
  providers: [
    {
      provide: Mailbox,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => {
        if (config.MAIL_TRANSPORT === 'memory') return new MemoryMailbox();
        return config.IMAP_HOST ? new ImapMailbox(config) : new DisabledMailbox();
      },
    },
    InboundMailService,
  ],
  exports: [InboundMailService],
})
export class InboundMailModule {}
