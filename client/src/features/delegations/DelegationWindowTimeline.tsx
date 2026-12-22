import { format } from 'date-fns';
import type { DelegationDto } from '@approveit/shared';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { DelegationListItem } from './DelegationCard';
import { dayColumn, parseDayLocal, timelineDays, toDayKey } from './format';

interface Bar {
  delegation: DelegationDto;
  start: number;
  span: number;
  label: string;
}

/** Positions each delegation on the 21-day grid, clipped to the visible span. */
function toBars(delegations: DelegationDto[], days: Date[]): Bar[] {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return [];

  return delegations.flatMap((delegation) => {
    const from = parseDayLocal(delegation.from);
    const to = parseDayLocal(delegation.to);
    // Windows entirely outside the grid are not drawn.
    if (to < first || from > last) return [];

    const start = dayColumn(from < first ? first : from, days);
    const end = dayColumn(to > last ? last : to, days);
    const clippedAtStart = from < first;
    const clippedAtEnd = to > last;

    const label =
      delegation.status === 'ACTIVE'
        ? `Active · ends ${format(to, 'MMM d')}`
        : delegation.status === 'SCHEDULED'
          ? `Scheduled · ${format(from, 'MMM d')}`
          : `Ended · ${format(to, 'MMM d')}`;

    return [
      {
        delegation,
        start,
        span: Math.max(1, end - start + 1),
        label: clippedAtStart || clippedAtEnd ? `${label} (partly shown)` : label,
      },
    ];
  });
}

const BAR_STYLE: Record<DelegationDto['status'], string> = {
  ACTIVE: 'bg-approved-soft border-approved/30 text-approved',
  SCHEDULED: 'bg-pending-soft border-pending/30 text-pending',
  ENDED: 'bg-withdrawn-soft border-withdrawn/30 text-withdrawn',
};

export interface DelegationWindowTimelineProps {
  delegations: DelegationDto[];
  today?: Date;
  /** Days drawn, ending `lead` days after today. Defaults to the 21-day spec. */
  span?: number;
  lead?: number;
  className?: string;
}

/**
 * Delegation windows on one axis: a 21-day grid with a today marker, bars
 * coloured by status. Below `md` the same data becomes a plain list, because a
 * 21-column grid is unreadable on a phone.
 */
export function DelegationWindowTimeline({
  delegations,
  today = new Date(),
  span = 21,
  lead = 14,
  className,
}: DelegationWindowTimelineProps) {
  const days = timelineDays(today, span, lead);
  const bars = toBars(delegations, days);
  const todayKey = toDayKey(today);
  const todayColumn = dayColumn(today, days);
  const isTodayVisible = days.some((day) => toDayKey(day) === todayKey);
  const rangeLabel = days.length
    ? `${format(days[0]!, 'MMM d')} – ${format(days[days.length - 1]!, 'MMM d')}`
    : '';

  return (
    <Card className={cn('p-4', className)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-title font-semibold text-ink">Delegation window timeline</h2>
        <span className="text-small text-faint">{rangeLabel}</span>
      </div>

      {delegations.length === 0 ? (
        <p className="py-6 text-center text-small text-faint">
          No delegations to plot yet. Create one to see its window here.
        </p>
      ) : (
        <>
          {/* Desktop: the grid from the spec. */}
          <div className="hidden md:block">
            <div
              aria-hidden="true"
              className="mb-2 grid text-[9.5px] text-faint"
              style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
            >
              {days.map((day) => (
                <span key={toDayKey(day)} className="text-center">
                  {format(day, 'd')}
                </span>
              ))}
            </div>

            <ul className="grid gap-2.5">
              {bars.map((bar) => (
                <li key={bar.delegation.id} className="flex items-center gap-3">
                  <span className="w-[130px] shrink-0 truncate text-small font-semibold text-ink">
                    {bar.delegation.toUser.name}
                  </span>
                  <div
                    className="relative grid flex-1"
                    style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
                  >
                    {isTodayVisible ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -bottom-1 border-l border-dashed border-line"
                        style={{ left: `${((todayColumn - 0.5) / span) * 100}%` }}
                      />
                    ) : null}
                    <div
                      className={cn(
                        'truncate rounded-[7px] border px-2.5 py-1.5 text-[10.5px] font-semibold',
                        BAR_STYLE[bar.delegation.status],
                      )}
                      style={{ gridColumn: `${bar.start} / span ${bar.span}` }}
                    >
                      {bar.label}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Mobile: the list form from the spec. */}
          <ul className="md:hidden">
            {delegations.map((delegation) => (
              <DelegationListItem key={delegation.id} delegation={delegation} />
            ))}
          </ul>
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-4 text-label text-faint">
        <span>┃ Today · {format(today, 'MMM d')}</span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 rounded-[2px] border border-approved/30 bg-approved-soft"
          />
          Active
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 rounded-[2px] border border-pending/30 bg-pending-soft"
          />
          Scheduled
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 rounded-[2px] border border-withdrawn/30 bg-withdrawn-soft"
          />
          Ended
        </span>
      </div>
    </Card>
  );
}
