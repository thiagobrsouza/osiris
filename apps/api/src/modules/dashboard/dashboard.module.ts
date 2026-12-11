import { Module } from '@nestjs/common';
import { ChangesModule } from '../changes/changes.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [ChangesModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
