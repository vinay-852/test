import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { DelegationDto } from '@approveit/shared';

/** `YYYY-MM-DD` at local midnight, so a day never shifts across time zones. */
export const parseDayLocal = (value: string): Date => parseISO(`${value}T00:00:00`);

export const toDayKey = (date: Date): string => format(date, 'yyyy-MM-dd');

/** "Dec 15 – Dec 24", collapsing the month when both ends share it. */
export function delegationWindow(from: string, to: string): string {
  const start = parseDayLocal(from);
  const end = parseDayLocal(to);
  if (from === to) return format(start, 'MMM d');
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${format(start, 'MMM d')} – ${format(end, sameMonth ? 'd' : 'MMM d')}`;
}

/** "ends in 8 days" / "starts tomorrow" / "ended 3 days ago". */
export function delegationWhen(delegation: DelegationDto, today = new Date()): string {
  const start = parseDayLocal(delegation.from);
  const end = parseDayLocal(delegation.to);
  const inDays = (target: Date) => differenceInCalendarDays(target, today);
  const phrase = (count: number, verb: string) => {
    if (count === 0) return `${verb} today`;
    if (count === 1) return `${verb} tomorrow`;
    if (count === -1) return `${verb} yesterday`;
    return count > 0 ? `${verb} in ${count} days` : `${verb} ${Math.abs(count)} days ago`;
  };

  if (delegation.status === 'ENDED') return phrase(inDays(end), 'ended');
  if (delegation.status === 'SCHEDULED') return phrase(inDays(start), 'starts');
  return phrase(inDays(end), 'ends');
}

/** The 21-day window drawn by the timeline: two weeks back, one week ahead. */
export function timelineDays(today = new Date(), span = 21, lead = 14): Date[] {
  const start = addDays(today, -lead);
  return Array.from({ length: span }, (_, index) => addDays(start, index));
}

/** 1-based grid column of a day inside the timeline, clamped to the span. */
export function dayColumn(date: Date, days: Date[]): number {
  const first = days[0];
  if (!first) return 1;
  const offset = differenceInCalendarDays(date, first);
  return Math.min(days.length, Math.max(1, offset + 1));
}
