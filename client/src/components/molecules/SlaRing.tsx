import { cn } from '@/lib/utils';
import { hoursLeft, slaTone, type SlaTone } from '@/lib/format';

const TONE_COLOUR: Record<SlaTone, string> = {
  ok: 'var(--color-approved)',
  warn: 'var(--color-pending)',
  danger: 'var(--color-rejected)',
};

const TONE_TEXT: Record<SlaTone, string> = {
  ok: 'text-approved',
  warn: 'text-pending',
  danger: 'text-rejected',
};

export interface SlaRingProps {
  /** ISO timestamp the current step is due. */
  dueAt: string | null;
  /** Timeout for the current step, in hours. */
  timeoutHours: number;
  /** Diameter in px. 30 in lists, 46 in the stepper, 56 elsewhere. */
  size?: number;
  className?: string;
  /** Fixed clock for tests. */
  now?: number;
}

/**
 * Countdown ring for the current approval step. Fill = time left ÷ that step's
 * own timeout: green above 50 %, amber down to 15 %, red below. Overdue keeps a
 * red halo and the label becomes "+Xh".
 */
export function SlaRing({ dueAt, timeoutHours, size = 46, className, now }: SlaRingProps) {
  const total = Math.max(timeoutHours, 1);
  const left = dueAt ? hoursLeft(dueAt, now) : total;
  const overdue = Boolean(dueAt) && left < 0;
  const percent = overdue ? 0 : Math.min(100, Math.max(0, Math.round((left / total) * 100)));
  const tone = slaTone(percent);
  const label = overdue ? `+${Math.abs(left)}h` : `${left}h`;
  const spoken = !dueAt
    ? 'Not started'
    : overdue
      ? `Overdue by ${Math.abs(left)} hours`
      : `${left} hours left`;

  return (
    <span
      role="img"
      aria-label={spoken}
      className={cn(
        'relative inline-grid shrink-0 place-items-center rounded-full',
        overdue && 'ring-4 ring-rejected/15',
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `conic-gradient(${TONE_COLOUR[tone]} ${percent}%, var(--color-surface-200) ${percent}% 100%)`,
        transition: 'background 500ms var(--ease-standard)',
      }}
    >
      <span
        aria-hidden="true"
        className="absolute rounded-full bg-surface"
        style={{ inset: Math.max(3, Math.round(size / 10)) }}
      />
      <span
        aria-hidden="true"
        className={cn('relative font-bold tabular-nums', TONE_TEXT[tone])}
        style={{ fontSize: Math.max(8.5, Math.round(size / 4.4)) }}
      >
        {label}
      </span>
    </span>
  );
}
