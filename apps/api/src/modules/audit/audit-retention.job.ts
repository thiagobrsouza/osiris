import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { withJobLock } from '../../jobs/job-lock';
import { AuditQueryService } from './audit-query.service';

/** Job diário de retenção da auditoria (03:00, horário de Brasília). */
@Injectable()
export class AuditRetentionJob {
  private readonly logger = new Logger(AuditRetentionJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditQueryService,
  ) {}

  @Cron('0 3 * * *', { name: 'audit-retention', timeZone: 'America/Sao_Paulo' })
  async run(): Promise<void> {
    await withJobLock(this.prisma, 'audit-retention', async () => {
      const removed = await this.audit.purgeExpired();
      this.logger.log({ removed }, 'Retenção da auditoria aplicada');
    });
  }
}
