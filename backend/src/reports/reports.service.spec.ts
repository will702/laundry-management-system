import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ReportsService — date bounds, validation, ranges', () => {
  let service: ReportsService;
  let prisma: {
    receipt: { findMany: jest.Mock; count: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      receipt: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };

    const module = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(ReportsService);
  });

  it('dayBounds: start is UTC midnight, end is UTC 23:59:59.999', async () => {
    await service.getDailySales('2025-06-15');
    const call = prisma.receipt.findMany.mock.calls[0][0];
    const { gte, lte } = call.where.createdAt;
    expect(gte.toISOString()).toBe('2025-06-15T00:00:00.000Z');
    expect(lte.toISOString()).toBe('2025-06-15T23:59:59.999Z');
  });

  it('monthBounds: spans full calendar month in UTC', async () => {
    await service.getMonthlySales(2025, 2);
    const call = prisma.receipt.findMany.mock.calls[0][0];
    const { gte, lte } = call.where.createdAt;
    expect(gte.toISOString()).toBe('2025-02-01T00:00:00.000Z');
    expect(lte.toISOString()).toBe('2025-02-28T23:59:59.999Z');
  });

  it('dayBounds: December 31 end-of-year boundary', async () => {
    await service.getDailySales('2025-12-31');
    const call = prisma.receipt.findMany.mock.calls[0][0];
    const { gte, lte } = call.where.createdAt;
    expect(gte.toISOString()).toBe('2025-12-31T00:00:00.000Z');
    expect(lte.toISOString()).toBe('2025-12-31T23:59:59.999Z');
  });

  it('monthBounds: handles 31-day month (January)', async () => {
    await service.getMonthlySales(2025, 1);
    const call = prisma.receipt.findMany.mock.calls[0][0];
    const { gte, lte } = call.where.createdAt;
    expect(gte.toISOString()).toBe('2025-01-01T00:00:00.000Z');
    expect(lte.toISOString()).toBe('2025-01-31T23:59:59.999Z');
  });

  it('rejects malformed dates with 400 instead of hitting the DB', async () => {
    await expect(service.getDailySales('garbage')).rejects.toThrow(BadRequestException);
    await expect(service.getDailySales('2025-13-45')).rejects.toThrow(BadRequestException);
    expect(prisma.receipt.findMany).not.toHaveBeenCalled();
  });

  it('daily range: zero-fills missing days across the span', async () => {
    // One receipt on the middle day only
    prisma.receipt.findMany.mockResolvedValueOnce([
      { totalAmountCents: 8000, subtotalCents: 8000, createdAt: new Date('2025-06-16T10:00:00Z') },
    ]);

    const result = await service.getDailyRange('2025-06-15', '2025-06-17');

    expect(result.days).toHaveLength(3);
    expect(result.days.map((d) => d.date)).toEqual(['2025-06-15', '2025-06-16', '2025-06-17']);
    expect(result.days[0]).toMatchObject({ receiptCount: 0, revenueCents: 0 });
    expect(result.days[1]).toMatchObject({ receiptCount: 1, revenueCents: 8000 });
    expect(result.days[2]).toMatchObject({ receiptCount: 0, revenueCents: 0 });
    expect(result.totalRevenueCents).toBe(8000);
  });

  it('daily range: rejects inverted and oversized ranges', async () => {
    await expect(service.getDailyRange('2025-06-17', '2025-06-15')).rejects.toThrow(BadRequestException);
    await expect(service.getDailyRange('2024-01-01', '2025-12-31')).rejects.toThrow(BadRequestException);
  });

  it('excel export: clamps the range to 366 days', async () => {
    await expect(
      service.generateExcel('2020-01-01', '2025-01-01', false),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.receipt.findMany).not.toHaveBeenCalled();
  });
});
