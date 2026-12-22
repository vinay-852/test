const MS_PER_DAY = 86_400_000;

/** Parses a `YYYY-MM-DD` string as a UTC midnight date. */
export function parseIsoDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
  return date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Counts Monday–Friday days between two `YYYY-MM-DD` dates, inclusive.
 * Returns 0 when `to` is before `from`.
 */
export function countWorkingDays(from: string, to: string): number {
  const start = parseIsoDate(from).getTime();
  const end = parseIsoDate(to).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;

  let count = 0;
  for (let time = start; time <= end; time += MS_PER_DAY) {
    if (!isWeekend(new Date(time))) count += 1;
  }
  return count;
}

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

export function todayIso(): string {
  return toIsoDate(new Date());
}
