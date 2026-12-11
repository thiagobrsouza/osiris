import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { DashboardService } from './dashboard.service';

/** Dashboard inicial da equipe interna (requisitante usa o portal). */
@ApiTags('dashboard')
@Controller('v1/dashboard')
@RequirePermission('tickets:manage')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  view(@CurrentAuth() auth: AuthContext) {
    return this.dashboard.view(auth.user);
  }
}
