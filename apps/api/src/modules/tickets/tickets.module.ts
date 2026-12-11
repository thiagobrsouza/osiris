import { Module } from '@nestjs/common';
import { PortalTicketsController } from './portal-tickets.controller';
import { PortalTicketsService } from './portal-tickets.service';
import { TicketNotifier } from './ticket-notifier.service';
import { TicketStatusesService } from './ticket-statuses.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [PortalTicketsController, TicketsController],
  providers: [PortalTicketsService, TicketsService, TicketStatusesService, TicketNotifier],
})
export class TicketsModule {}
