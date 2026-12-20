import {
  Controller, Get, Query, Res, UseGuards, BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { parseDayBounds } from '../common/parse-date.util';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('daily-sales')
  getDailySales(@Query('date') date?: string) {
    const dateStr = date ?? new Date().toISOString().split('T')[0];
    parseDayBounds(dateStr, 'date'); // validate before hitting the DB
    return this.reportsService.getDailySales(dateStr);
  }

  /** GET /reports/daily-range?from=YYYY-MM-DD&to=YYYY-MM-DD — per-day totals in one query */
  @Get('daily-range')
  getDailyRange(@Query('from') from?: string, @Query('to') to?: string) {
    if (!from || !to) {
      throw new BadRequestException('from and to are required (YYYY-MM-DD)');
    }
    return this.reportsService.getDailyRange(from, to);
  }

  @Get('monthly-sales')
  getMonthlySales(
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    const now = new Date();
    const y = year ? parseInt(year, 10) : now.getUTCFullYear();
    const m = month ? parseInt(month, 10) : now.getUTCMonth() + 1;
    if (isNaN(y) || isNaN(m) || m < 1 || m > 12) {
      throw new BadRequestException('Invalid year or month');
    }
    return this.reportsService.getMonthlySales(y, m);
  }

  // ── On-demand Excel export ───────────────────────────────────────────────

  @Get('excel-export')
  async excelExport(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
    @Query('include_deleted') includeDeleted: string,
    @Res() res: Response,
  ) {
    if (!startDate || !endDate) {
      throw new BadRequestException('start_date and end_date are required');
    }

    const buffer = await this.reportsService.generateExcel(
      startDate,
      endDate,
      includeDeleted === 'true',
    );

    const filename = `Laporan_Laundry_${startDate}_to_${endDate}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(buffer));
  }
}
