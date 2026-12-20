import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parseDayBounds, daysBetween } from '../common/parse-date.util';
import * as ExcelJS from 'exceljs';

// Header fields shared by list-style report queries — slim select, no items join.
const RECEIPT_SELECT = {
  id: true,
  clientName: true,
  employeeName: true,
  subtotalCents: true,
  discountPercent: true,
  totalAmountCents: true,
  status: true,
  createdAt: true,
} as const;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Helpers ───────────────────────────────────────────────────────────────

  private monthBounds(year: number, month: number): { start: Date; end: Date } {
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)); // day 0 = last day of prev month
    return { start, end };
  }

  // ── Daily sales ───────────────────────────────────────────────────────────

  async getDailySales(dateStr: string) {
    const { start, end } = parseDayBounds(dateStr, 'date', 'today');

    const receipts = await this.prisma.receipt.findMany({
      where: {
        isDeleted: false,
        createdAt: { gte: start, lte: end },
      },
      select: RECEIPT_SELECT,
      orderBy: { createdAt: 'asc' },
    });

    const totalRevenueCents = receipts.reduce((s, r) => s + r.totalAmountCents, 0);
    const totalSubtotalCents = receipts.reduce((s, r) => s + r.subtotalCents, 0);

    return {
      date: dateStr,
      receiptCount: receipts.length,
      totalRevenueCents,
      totalSubtotalCents,
      totalDiscountCents: totalSubtotalCents - totalRevenueCents,
      receipts,
    };
  }

  // ── Daily range (one query for multi-day charts) ──────────────────────────

  /**
   * Per-day totals for a `from`–`to` range (inclusive, max 62 days).
   * Missing days are zero-filled so charts get a continuous axis.
   */
  async getDailyRange(fromStr: string, toStr: string) {
    parseDayBounds(fromStr, 'from');
    parseDayBounds(toStr, 'to');
    const span = daysBetween(fromStr, toStr);
    if (span < 0) throw new BadRequestException('from must be before to');
    if (span > 62) throw new BadRequestException('Range is limited to 62 days');

    const start = new Date(fromStr + 'T00:00:00Z');
    const end = new Date(toStr + 'T23:59:59.999Z');

    const receipts = await this.prisma.receipt.findMany({
      where: {
        isDeleted: false,
        createdAt: { gte: start, lte: end },
      },
      select: { totalAmountCents: true, subtotalCents: true, createdAt: true },
    });

    const byDay = new Map<string, { receiptCount: number; revenueCents: number }>();
    for (const r of receipts) {
      const day = r.createdAt.toISOString().split('T')[0];
      const entry = byDay.get(day) ?? { receiptCount: 0, revenueCents: 0 };
      entry.receiptCount += 1;
      entry.revenueCents += r.totalAmountCents;
      byDay.set(day, entry);
    }

    // Zero-fill the full range
    const days: Array<{ date: string; receiptCount: number; revenueCents: number }> = [];
    for (let i = 0; i <= span; i++) {
      const d = new Date(start.getTime() + i * 86_400_000).toISOString().split('T')[0];
      const entry = byDay.get(d) ?? { receiptCount: 0, revenueCents: 0 };
      days.push({ date: d, ...entry });
    }

    return {
      from: fromStr,
      to: toStr,
      totalReceiptCount: receipts.length,
      totalRevenueCents: receipts.reduce((s, r) => s + r.totalAmountCents, 0),
      days,
    };
  }

  // ── Monthly sales ─────────────────────────────────────────────────────────

  async getMonthlySales(year: number, month: number) {
    const { start, end } = this.monthBounds(year, month);

    const receipts = await this.prisma.receipt.findMany({
      where: {
        isDeleted: false,
        createdAt: { gte: start, lte: end },
      },
      select: RECEIPT_SELECT,
      orderBy: { createdAt: 'asc' },
    });

    // Group by day
    const byDay: Record<string, { count: number; revenueCents: number }> = {};
    for (const r of receipts) {
      const day = r.createdAt.toISOString().split('T')[0];
      if (!byDay[day]) byDay[day] = { count: 0, revenueCents: 0 };
      byDay[day].count += 1;
      byDay[day].revenueCents += r.totalAmountCents;
    }

    // Group by employee
    const byEmployee: Record<string, { name: string; count: number; revenueCents: number }> = {};
    for (const r of receipts) {
      if (!byEmployee[r.employeeName]) {
        byEmployee[r.employeeName] = { name: r.employeeName, count: 0, revenueCents: 0 };
      }
      byEmployee[r.employeeName].count += 1;
      byEmployee[r.employeeName].revenueCents += r.totalAmountCents;
    }

    return {
      year,
      month,
      receiptCount: receipts.length,
      totalRevenueCents: receipts.reduce((s, r) => s + r.totalAmountCents, 0),
      dailyBreakdown: Object.entries(byDay).map(([date, v]) => ({ date, ...v })),
      employeeBreakdown: Object.values(byEmployee).sort((a, b) => b.revenueCents - a.revenueCents),
    };
  }

  // ── Excel export ──────────────────────────────────────────────────────────

  async generateExcel(startDateStr: string, endDateStr: string, includeDeleted = false): Promise<ExcelJS.Buffer> {
    const { start } = parseDayBounds(startDateStr, 'start_date');
    const { end } = parseDayBounds(endDateStr, 'end_date');
    const span = daysBetween(startDateStr, endDateStr);
    if (span < 0) throw new BadRequestException('start_date must be before end_date');
    if (span > 365) throw new BadRequestException('Export range is limited to 366 days');

    const receipts = await this.prisma.receipt.findMany({
      where: {
        ...(!includeDeleted ? { isDeleted: false } : {}),
        createdAt: { gte: start, lte: end },
      },
      include: { items: true },
      orderBy: { createdAt: 'asc' },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Mass Laundry';
    workbook.created = new Date();

    // ── Sheet 1: Laporan Transaksi ──────────────────────────────────────────
    const txSheet = workbook.addWorksheet('Laporan Transaksi');
    txSheet.columns = [
      { header: 'No.', key: 'no', width: 6 },
      { header: 'ID Bon', key: 'id', width: 38 },
      { header: 'Tanggal', key: 'createdAt', width: 20 },
      { header: 'Nama Pelanggan', key: 'clientName', width: 25 },
      { header: 'Karyawan', key: 'employeeName', width: 20 },
      { header: 'Subtotal (Rp)', key: 'subtotal', width: 18 },
      { header: 'Diskon (%)', key: 'discountPercent', width: 12 },
      { header: 'Total (Rp)', key: 'total', width: 18 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Item', key: 'items', width: 40 },
    ];

    // Bold + background header row
    txSheet.getRow(1).font = { bold: true };
    txSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD3D3D3' },
    };

    const STATUS_ID: Record<string, string> = {
      pending: 'Menunggu',
      ready: 'Siap',
      completed: 'Selesai',
      deleted: 'Dihapus',
    };

    receipts.forEach((r, i) => {
      const itemSummary = r.items
        .map((it) => `${it.serviceName} x${it.quantity}`)
        .join(', ');
      txSheet.addRow({
        no: i + 1,
        id: r.id,
        createdAt: r.createdAt.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
        clientName: r.clientName,
        employeeName: r.employeeName,
        subtotal: r.subtotalCents,
        discountPercent: r.discountPercent,
        total: r.totalAmountCents,
        status: STATUS_ID[r.status] ?? r.status,
        items: itemSummary,
      });
    });

    // Auto-filter
    txSheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: txSheet.columns.length },
    };

    // ── Sheet 2: Ringkasan ─────────────────────────────────────────────────
    const sumSheet = workbook.addWorksheet('Ringkasan');

    const totalRevenueCents = receipts.filter(r => !r.isDeleted).reduce((s, r) => s + r.totalAmountCents, 0);
    const totalSubtotalCents = receipts.filter(r => !r.isDeleted).reduce((s, r) => s + r.subtotalCents, 0);
    const totalDiscountCents = totalSubtotalCents - totalRevenueCents;
    const activeCount = receipts.filter(r => !r.isDeleted).length;
    const deletedCount = receipts.filter(r => r.isDeleted).length;

    const summaryData: Array<[string, string | number]> = [
      ['Laporan Laundry', ''],
      ['Periode', `${startDateStr} s/d ${endDateStr}`],
      ['', ''],
      ['RINGKASAN', ''],
      ['Total Bon Aktif', activeCount],
      ['Total Bon Dihapus', deletedCount],
      ['Subtotal', totalSubtotalCents],
      ['Total Diskon', totalDiscountCents],
      ['Total Pendapatan', totalRevenueCents],
      ['', ''],
      ['PER KARYAWAN', ''],
    ];

    summaryData.forEach(([label, value]) => {
      sumSheet.addRow([label, value]);
    });

    // Bold section headers
    [1, 4, 11].forEach(rowNum => {
      sumSheet.getRow(rowNum).font = { bold: true };
    });

    // Per-employee breakdown
    const byEmployee: Record<string, { count: number; revenueCents: number }> = {};
    for (const r of receipts.filter(r => !r.isDeleted)) {
      if (!byEmployee[r.employeeName]) byEmployee[r.employeeName] = { count: 0, revenueCents: 0 };
      byEmployee[r.employeeName].count += 1;
      byEmployee[r.employeeName].revenueCents += r.totalAmountCents;
    }

    sumSheet.addRow(['Karyawan', 'Jumlah Bon', 'Total (Rp)']);
    sumSheet.getRow(sumSheet.rowCount).font = { bold: true };

    Object.entries(byEmployee)
      .sort(([, a], [, b]) => b.revenueCents - a.revenueCents)
      .forEach(([name, v]) => {
        sumSheet.addRow([name, v.count, v.revenueCents]);
      });

    sumSheet.getColumn(1).width = 30;
    sumSheet.getColumn(2).width = 20;
    sumSheet.getColumn(3).width = 20;

    return workbook.xlsx.writeBuffer();
  }
}
