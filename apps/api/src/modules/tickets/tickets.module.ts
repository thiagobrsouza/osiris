import { Module } from '@nestjs/common';
import { PortalTicketsController } from './portal-tickets.controller';
import { PortalTicketsService } from './portal-tickets.service';
import { TicketNotifier } from './ticket-notifier.service';
import { TicketStatusesService } from './ticket-statuses.service';

@Module({
  controllers: [PortalTicketsController],
  providers: [PortalTicketsService, TicketStatusesService, TicketNotifier],
})
export class TicketsModule {}
