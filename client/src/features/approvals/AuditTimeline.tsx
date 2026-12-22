import { format, isToday, parseISO } from 'date-fns';
import {
  Ban,
  Check,
  CircleDot,
  CornerUpLeft,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
  UserRoundCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { AuditEventDto, AuditEventType } from '@approveit/shared';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const EVENT_STYLE: Record<AuditEventType, { icon: typeof Check; tone: string; label: string }> = {
  SUBMITTED: { icon: Send, tone: 'bg-leave-soft text-leave', label: 'Submitted' },
  APPROVED: { icon: Check, tone: 'bg-approved-soft text-approved', label: 'Approved' },
  REJECTED: { icon: X, tone: 'bg-rejected-soft text-rejected', label: 'Rejected' },
  SENT_BACK: { icon: CornerUpLeft, tone: 'bg-sent-soft text-sent', label: 'Sent back' },
  RESUBMITTED: { icon: RotateCcw, tone: 'bg-cancelled-soft text-cancelled', label: 'Resubmitted' },
  ESCALATED: { icon: CornerUpLeft, tone: 'bg-pending-soft text-pending', label: 'Escalated' },
  DELEGATED: { icon: UserRoundCheck, tone: 'bg-sent-soft text-sent', label: 'Delegated' },
  WITHDRAWN: { icon: Undo2, tone: 'bg-withdrawn-soft text-withdrawn', label: 'Withdrawn' },
  CANCELLED: { icon: Ban, tone: 'bg-cancelled-soft text-cancelled', label: 'Cancelled' },
  SYSTEM: { icon: Sparkles, tone: 'bg-surface-200 text-muted', label: 'System' },
};

const when = (iso: string) => {
  const date = parseISO(iso);
  return isToday(date) ? format(date, 'HH:mm') : format(date, 'd MMM · HH:mm');
};

const PAGE_SIZE = 6;

interface AuditTimelineProps {
  events: AuditEventDto[];
  /** Show only the first page with a "Show more" button. */
  collapsible?: boolean;
  className?: string;
}

/** Newest first, one row per event, comments clamped behind "Show more". */
export function AuditTimeline({ events, collapsible = true, className }: AuditTimelineProps) {
  const [expanded, setExpanded] = useState(!collapsible);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});

  if (events.length === 0) {
    return <p className={cn('py-4 text-center text-small text-faint', className)}>No history yet.</p>;
  }

  const ordered = [...events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const visible = expanded ? ordered : ordered.slice(0, PAGE_SIZE);
  const hidden = ordered.length - visible.length;

  return (
    <div className={className}>
      <ol className="relative grid gap-3 border-l border-line-2 pl-4">
        {visible.map((event) => {
          const style = EVENT_STYLE[event.type];
          const Icon = style.icon;
          const commentOpen = openComments[event.id] ?? false;
          // Only long messages need the clamp; the event message is the detail.
          const longComment = event.message.length > 140;

          return (
            <li key={event.id} className="relative">
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-0 -left-[26px] grid size-5 place-items-center rounded-full',
                  style.tone,
                )}
              >
                <Icon className="size-3" />
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {event.actor ? (
                  <UserAvatar name={event.actor.name} className="size-5" />
                ) : (
                  <CircleDot className="size-4 text-faint" aria-hidden="true" />
                )}
                <span className={cn('text-body text-ink-2', !commentOpen && longComment && 'line-clamp-4')}>
                  <strong className="text-ink">{event.actor?.name ?? 'System'}</strong>{' '}
                  {event.message}
                </span>
                {event.onBehalfOf ? (
                  <span className="rounded-full bg-sent-soft px-1.5 py-0.5 text-label font-semibold text-sent">
                    on behalf of {event.onBehalfOf}
                  </span>
                ) : null}
                <time dateTime={event.at} className="ml-auto text-small text-faint">
                  {when(event.at)}
                </time>
              </div>

              {longComment && !commentOpen ? (
                <button
                  type="button"
                  onClick={() => setOpenComments((prev) => ({ ...prev, [event.id]: true }))}
                  className="mt-0.5 text-small font-semibold text-primary-600 hover:underline"
                >
                  Show more
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>

      {hidden > 0 || expanded ? (
        <div className="mt-3 text-center">
          <Button
            variant="link"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Show less' : `Show ${hidden} more`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
