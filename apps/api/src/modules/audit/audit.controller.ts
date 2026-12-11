import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/auth/permission.guard';
import type { Page } from '../../common/http/pagination';
import { ZodPipe } from '../../common/http/zod-pipe';
import {
  AuditQueryService,
  auditFilterSchema,
  type AuditFilter,
  type AuditOptions,
  type AuditItem,
} from './audit-query.service';

@ApiTags('audit')
@Controller('v1/audit')
export class AuditController {
  constructor(private readonly audit: AuditQueryService) {}

  @Get('options')
  @RequirePermission('audit:read')
  options(): Promise<AuditOptions> {
    return this.audit.options();
  }

  /** H19: só admin (403 para os demais). */
  @Get()
  @RequirePermission('audit:read')
  list(@Query(new ZodPipe(auditFilterSchema)) filter: AuditFilter): Promise<Page<AuditItem>> {
    return this.audit.list(filter);
  }
}
