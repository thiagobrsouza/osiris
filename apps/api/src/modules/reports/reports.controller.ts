import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { ZodPipe } from '../../common/http/zod-pipe';
import { type TicketReportInput, ticketReportSchema } from './reports.schemas';
import { ReportsService } from './reports.service';

@ApiTags('Relatórios')
@Controller('v1/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('options')
  @RequirePermission('reports:read')
  options(@CurrentAuth() auth: AuthContext) {
    return this.reports.options(auth.user);
  }

  @Get('tickets')
  @RequirePermission('reports:read')
  tickets(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(ticketReportSchema)) filter: TicketReportInput,
  ) {
    return this.reports.tickets(auth.user, filter);
  }

  /** "Gerar planilha": mesmo relatório em XLSX, com a lista dos chamados. */
  @Get('tickets.xlsx')
  @RequirePermission('reports:read')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Cache-Control', 'no-store')
  async ticketsXlsx(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(ticketReportSchema)) filter: TicketReportInput,
    @Res() res: Response,
  ) {
    const { filename, file } = await this.reports.ticketsXlsx(auth.user, filter);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(file);
  }
}
