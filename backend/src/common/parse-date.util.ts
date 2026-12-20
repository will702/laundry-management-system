import { BadRequestException } from '@nestjs/common';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a strict `YYYY-MM-DD` query param into UTC day bounds.
 * Throws 400 on anything else — raw `new Date(str)` accepts garbage
 * and produces invalid queries / Prisma errors.
 */
export function parseDayBounds(
  value: string | undefined,
  label: string,
  fallback?: 'today',
): { start: Date; end: Date; dateStr: string } {
  if (!value) {
    if (fallback === 'today') value = new Date().toISOString().split('T')[0];
    else throw new BadRequestException(`${label} is required (YYYY-MM-DD)`);
  }
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value + 'T00:00:00Z'))) {
    throw new BadRequestException(`${label} must be a valid YYYY-MM-DD date`);
  }
  const [y, m, d] = value.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
  return { start, end, dateStr: value };
}

/** Days between two YYYY-MM-DD strings (inclusive span = diff + 1). */
export function daysBetween(fromStr: string, toStr: string): number {
  const from = Date.parse(fromStr + 'T00:00:00Z');
  const to = Date.parse(toStr + 'T00:00:00Z');
  return Math.round((to - from) / 86_400_000);
}
