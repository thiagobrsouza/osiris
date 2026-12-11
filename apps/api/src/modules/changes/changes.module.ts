import { Module } from '@nestjs/common';
import {
  ChangeApprovalController,
  ChangesController,
  PortalChangesController,
} from './changes.controller';
import { ChangesService } from './changes.service';

@Module({
  controllers: [ChangesController, PortalChangesController, ChangeApprovalController],
  providers: [ChangesService],
  exports: [ChangesService],
})
export class ChangesModule {}
