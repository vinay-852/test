import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';

const MS_PER_DAY = 86_400_000;

/** Parses a `YYYY-MM-DD` value as a local midnight date (no timezone shift). */
export function parseDay(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

/** Monday–Friday days between two `YYYY-MM-DD` dates, inclusive. Mirrors the server. */
export function countWorkingDays(from: string, to: string): number {
  if (!from || !to) return 0;
  const start = parseDay(from).getTime();
  const end = parseDay(to).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  let count = 0;
  for (let time = start; time <= end; time += MS_PER_DAY) {
    if (!isWeekend(new Date(time))) count += 1;
  }
  return count;
}

const isValidDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDay(value).getTime());

/** Dates in flight (a half-typed input) fall back to a dash rather than throwing. */
export function formatDay(value: string, pattern = 'd MMM yyyy'): string {
  return isValidDay(value) ? format(parseDay(value), pattern) : '—';
}

export function formatDayRange(from: string, to: string): string {
  if (!isValidDay(from) || !isValidDay(to)) return 'Pick the dates';
  if (from === to) return format(parseDay(from), 'd MMM yyyy');
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${format(parseDay(from), sameMonth ? 'd' : 'd MMM')} – ${format(parseDay(to), 'd MMM yyyy')}`;
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), 'd MMM yyyy, HH:mm');
}

export function formatRelative(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Math.abs(diffMs) < 60_000) return 'just now';
  if (isToday(date)) return format(date, 'HH:mm');
  if (isYesterday(date)) return `Yesterday ${format(date, 'HH:mm')}`;
  if (Math.abs(diffMs) > 28 * MS_PER_DAY) return format(date, 'd MMM');
  return formatDistanceToNowStrict(date, { addSuffix: true });
}

export function formatMoney(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function dayWord(days: number): string {
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

/** Hours remaining until `dueAt`, rounded down; negative once overdue. */
export function hoursLeft(dueAt: string, now: number = Date.now()): number {
  return Math.floor((new Date(dueAt).getTime() - now) / 3_600_000);
}

export type SlaTone = 'ok' | 'warn' | 'danger';

export function slaTone(percent: number): SlaTone {
  if (percent > 50) return 'ok';
  if (percent >= 15) return 'warn';
  return 'danger';
}
