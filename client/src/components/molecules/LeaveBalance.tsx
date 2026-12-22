import type { LeaveBalanceDto } from '@approveit/shared';
import { cn } from '@/lib/utils';
import { dayWord } from '@/lib/format';

export interface LeaveBalanceProps {
  balance: LeaveBalanceDto;
  /** Days this draft request would take. */
  requestedDays?: number;
  className?: string;
}

/**
 * Stacked balance bar: used, pending, this request, then what is left. The
 * numbers repeat beside the bar so the meaning never depends on colour alone.
 */
export function LeaveBalance({ balance, requestedDays = 0, className }: LeaveBalanceProps) {
  const total = Math.max(balance.entitled, 1);
  const used = balance.used;
  const pending = balance.pending;
  const requested = Math.max(0, requestedDays);
  const left = Math.max(0, balance.available - requested);
  const over = requested > balance.available;

  const width = (days: number) => `${Math.min(100, (days / total) * 100)}%`;

  return (
    <div className={cn('grid gap-2', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-small">
        <span className="font-semibold text-ink">Balance preview</span>
        <span className={cn('tabular-nums', over ? 'font-semibold text-rejected' : 'text-muted')}>
          Available {balance.available} → {left} {left === 1 ? 'day' : 'days'}
        </span>
      </div>

      <div
        className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface-200"
        role="img"
        aria-label={`${used} days used, ${pending} days pending, ${requested} days for this request, ${left} days left of ${balance.entitled}`}
      >
        <span className="h-full bg-primary-500" style={{ width: width(used) }} />
        <span
          className="h-full"
          style={{
            width: width(pending),
            backgroundImage:
              'repeating-linear-gradient(45deg, var(--color-pending) 0 4px, var(--color-pending-soft) 4px 8px)',
          }}
        />
        <span
          className="h-full"
          style={{
            width: width(requested),
            backgroundImage:
              'repeating-linear-gradient(45deg, var(--color-rejected) 0 4px, var(--color-rejected-soft) 4px 8px)',
          }}
        />
        <span className="h-full bg-approved/40" style={{ width: width(left) }} />
      </div>

      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-small text-faint">
        <li>
          <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-primary-500 align-middle" />
          {dayWord(used)} used
        </li>
        <li>
          <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-pending align-middle" />
          {dayWord(pending)} pending
        </li>
        <li className={over ? 'font-semibold text-rejected' : 'text-rejected'}>
          <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-rejected align-middle" />
          {dayWord(requested)} this request
        </li>
        <li>
          <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-approved/50 align-middle" />
          {dayWord(left)} left
        </li>
      </ul>

      {over ? (
        <p role="alert" className="text-small font-semibold text-rejected">
          This request needs {dayWord(requested)} but only {dayWord(balance.available)} are available.
        </p>
      ) : null}
    </div>
  );
}
