import { Module } from '@nestjs/common';
import { PortalTicketsController } from './portal-tickets.controller';
import { PortalTicketsService } from './portal-tickets.service';
import { TicketAutomationService } from './ticket-automation.service';
import { TicketFlowService } from './ticket-flow.service';
import { TicketSettingsController } from './ticket-settings.controller';
import { TicketStatusAdminService } from './ticket-status-admin.service';
import { TicketNotifier } from './ticket-notifier.service';
import { TicketStatusesService } from './ticket-statuses.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [PortalTicketsController, TicketsController, TicketSettingsController],
  providers: [
    TicketAutomationService,
    TicketFlowService,
    TicketStatusAdminService,
    PortalTicketsService,
    TicketsService,
    TicketStatusesService,
    TicketNotifier,
  ],
  exports: [PortalTicketsService, TicketNotifier],
})
export class TicketsModule {}
