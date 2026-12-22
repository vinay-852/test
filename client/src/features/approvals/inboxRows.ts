import { format, parseISO } from 'date-fns';
import type { InboxItem } from '@approveit/shared';

const shortDate = (iso: string) => {
  try {
    return format(parseISO(iso), 'd MMM');
  } catch {
    return iso;
  }
};

/** "Dec 28 – Jan 2 · 4 days" or "₹1,800 · Taxi to client site". */
export function summaryOf(item: InboxItem): string {
  if (item.type === 'EXPENSE') {
    const amount = item.amount == null ? '—' : `₹${item.amount.toLocaleString('en-IN')}`;
    return `${amount} · ${item.reason}`;
  }
  return `${shortDate(item.dates.from)} – ${shortDate(item.dates.to)} · ${item.dates.workingDays} days`;
}

/** "Step 1 · Reporting manager". */
export function waitingAt(item: InboxItem): string {
  const step = item.steps.find((s) => s.index === item.currentStep.index);
  if (!step) return `Step ${item.currentStep.index}`;
  return `Step ${step.index} · ${step.role === 'HR' ? 'HR' : 'Reporting manager'}`;
}
