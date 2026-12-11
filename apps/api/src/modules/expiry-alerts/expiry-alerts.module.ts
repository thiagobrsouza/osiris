import { Module } from '@nestjs/common';
import { ExpiryAlertsJob } from './expiry-alerts.job';

@Module({ providers: [ExpiryAlertsJob], exports: [ExpiryAlertsJob] })
export class ExpiryAlertsModule {}
