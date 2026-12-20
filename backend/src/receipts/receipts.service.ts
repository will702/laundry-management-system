import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parseDayBounds } from '../common/parse-date.util';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { UpdateReceiptStatusDto } from './dto/update-receipt-status.dto';
import { DeleteReceiptDto } from './dto/delete-receipt.dto';

// Upper bound for list-style queries — protects the function from
// unbounded payloads without changing normal POS usage (50–100 rows).
const MAX_LIST_LIMIT = 200;

@Injectable()
export class ReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateReceiptDto, employeeId: string) {
    // Look up employee name
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, name: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    // Resolve client name — either from DB (if clientId given) or use provided clientName
    let resolvedClientName = dto.clientName;
    if (dto.clientId) {
      const client = await this.prisma.client.findUnique({ where: { id: dto.clientId } });
      if (!client) throw new NotFoundException(`Client ${dto.clientId} not found`);
      resolvedClientName = client.name;
    }

    // Batch-resolve all referenced services in ONE query
    const serviceIds = [...new Set(dto.items.map((i) => i.serviceId).filter(Boolean))] as string[];
    const services = serviceIds.length
      ? await this.prisma.service.findMany({
          where: { id: { in: serviceIds }, isActive: true },
          select: { id: true, name: true, basePriceCents: true },
        })
      : [];
    const serviceById = new Map(services.map((s) => [s.id, s]));

    // Server-side total recomputation — IGNORE any client-supplied totals
    let subtotalCents = 0;
    const resolvedItems: Array<{
      serviceId?: string;
      serviceName: string;
      itemType?: string;
      quantity: number;
      pricePerItem: number;
      lineTotal: number;
    }> = [];

    for (const item of dto.items) {
      let pricePerItem = 0;
      let serviceName = item.serviceName;

      if (item.serviceId) {
        const service = serviceById.get(item.serviceId);
        if (!service) {
          throw new UnprocessableEntityException(`Service ${item.serviceId} not found or inactive`);
        }
        pricePerItem = service.basePriceCents;
        serviceName = service.name; // canonical name from DB
      }
      // If no serviceId (walk-in custom item), pricePerItem stays 0 — acceptable for notes-only items

      const lineTotal = pricePerItem * item.quantity;
      subtotalCents += lineTotal;
      resolvedItems.push({
        serviceId: item.serviceId,
        serviceName,
        itemType: item.itemType,
        quantity: item.quantity,
        pricePerItem,
        lineTotal,
      });
    }

    // Validate discount
    if (dto.discountPercent < 0 || dto.discountPercent > 100) {
      throw new BadRequestException('discountPercent must be 0–100');
    }
    const discountAmountCents = Math.round(subtotalCents * dto.discountPercent / 100);
    const totalAmountCents = subtotalCents - discountAmountCents;

    const receipt = await this.prisma.receipt.create({
      data: {
        clientId: dto.clientId,
        employeeId,
        clientName: resolvedClientName,
        employeeName: employee.name,
        subtotalCents,
        discountPercent: dto.discountPercent,
        totalAmountCents,
        notes: dto.notes,
        items: {
          create: resolvedItems,
        },
      },
      include: { items: true },
    });

    return receipt;
  }

  async findAll(options: { limit?: number; employeeId?: string; includeDeleted?: boolean } = {}) {
    const requested = options.limit ?? 100;
    // Guard against NaN / 0 / absurd values
    const limit = Number.isFinite(requested)
      ? Math.min(Math.max(Math.trunc(requested), 1), MAX_LIST_LIMIT)
      : 100;
    const { employeeId, includeDeleted = false } = options;
    return this.prisma.receipt.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        ...(!includeDeleted ? { isDeleted: false } : {}),
      },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async findOne(id: string) {
    const receipt = await this.prisma.receipt.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!receipt || receipt.isDeleted) {
      throw new NotFoundException(`Receipt ${id} not found`);
    }
    return receipt;
  }

  async updateStatus(id: string, dto: UpdateReceiptStatusDto) {
    const receipt = await this.prisma.receipt.findUnique({ where: { id } });
    if (!receipt || receipt.isDeleted) throw new NotFoundException(`Receipt ${id} not found`);

    return this.prisma.receipt.update({
      where: { id },
      data: { status: dto.status },
      include: { items: true },
    });
  }

  async softDelete(id: string, dto: DeleteReceiptDto, deletedById: string) {
    const receipt = await this.prisma.receipt.findUnique({ where: { id } });
    if (!receipt || receipt.isDeleted) throw new NotFoundException(`Receipt ${id} not found`);

    return this.prisma.receipt.update({
      where: { id },
      data: {
        isDeleted: true,
        status: 'deleted',
        deletedAt: new Date(),
        deletedById,
        deleteReason: dto.reason,
      },
      include: { items: true },
    });
  }

  async getPrintPayload(id: string) {
    const receipt = await this.prisma.receipt.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!receipt) throw new NotFoundException(`Receipt ${id} not found`);

    const settings = await this.prisma.settings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });

    return {
      // Business info
      businessName: settings.businessName,
      businessAddress: settings.businessAddress,
      businessPhone: settings.businessPhone,
      footerNotes: settings.footerNotes,
      // Receipt data
      ...receipt,
      // Timestamp
      printTimestamp: new Date().toISOString(),
    };
  }

  // ── Audit endpoints ────────────────────────────────────────────────────────

  async getReceiptsByEmployee() {
    // Two grouped queries instead of one full scan per employee
    const [grouped, employees] = await Promise.all([
      this.prisma.receipt.groupBy({
        by: ['employeeId'],
        where: { isDeleted: false },
        _count: { _all: true },
        _sum: { totalAmountCents: true },
      }),
      this.prisma.employee.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
      }),
    ]);

    const nameById = new Map(employees.map((e) => [e.id, e.name]));
    return grouped
      .map((g) => ({
        employeeId: g.employeeId,
        employeeName: nameById.get(g.employeeId) ?? '—',
        receiptCount: g._count._all,
        totalRevenueCents: g._sum.totalAmountCents ?? 0,
      }))
      .sort((a, b) => b.totalRevenueCents - a.totalRevenueCents);
  }

  async getDeletedReceipts() {
    return this.prisma.receipt.findMany({
      where: { isDeleted: true },
      include: { items: true },
      orderBy: { deletedAt: 'desc' },
      take: MAX_LIST_LIMIT,
    });
  }

  async getEmployeeActivity(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, name: true },
    });
    if (!employee) throw new NotFoundException(`Employee ${employeeId} not found`);

    const receipts = await this.prisma.receipt.findMany({
      where: { employeeId, isDeleted: false },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_LIST_LIMIT,
    });

    return { employee, receipts };
  }

  async getDailySummary(dateStr?: string) {
    const { start, end } = parseDayBounds(dateStr, 'date', 'today');

    const receipts = await this.prisma.receipt.findMany({
      where: {
        isDeleted: false,
        createdAt: { gte: start, lte: end },
      },
      include: { items: true },
    });

    return {
      date: start.toISOString().split('T')[0],
      receiptCount: receipts.length,
      totalRevenueCents: receipts.reduce((s, r) => s + r.totalAmountCents, 0),
      receipts,
    };
  }
}
