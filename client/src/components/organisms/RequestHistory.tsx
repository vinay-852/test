import { CheckCircle2, Info, RotateCcw, Send, ShieldAlert, Undo2, XCircle } from 'lucide-react';
import type { AuditEventDto, AuditEventType } from '@approveit/shared';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

const EVENT_ICON: Record<AuditEventType, typeof CheckCircle2> = {
  SUBMITTED: Send,
  APPROVED: CheckCircle2,
  REJECTED: XCircle,
  SENT_BACK: Undo2,
  RESUBMITTED: RotateCcw,
  WITHDRAWN: Undo2,
  CANCELLED: XCircle,
  ESCALATED: ShieldAlert,
  DELEGATED: RotateCcw,
  SYSTEM: Info,
};

const EVENT_TONE: Record<AuditEventType, string> = {
  SUBMITTED: 'bg-primary-50 text-primary-600',
  APPROVED: 'bg-approved-soft text-approved',
  REJECTED: 'bg-rejected-soft text-rejected',
  SENT_BACK: 'bg-sent-soft text-sent',
  RESUBMITTED: 'bg-cancelled-soft text-cancelled',
  WITHDRAWN: 'bg-withdrawn-soft text-withdrawn',
  CANCELLED: 'bg-cancelled-soft text-cancelled',
  ESCALATED: 'bg-escalated-soft text-escalated',
  DELEGATED: 'bg-sent-soft text-sent',
  SYSTEM: 'bg-surface-200 text-ink-2',
};

const EVENT_WORD: Record<AuditEventType, string> = {
  SUBMITTED: 'Raised',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SENT_BACK: 'Sent back',
  RESUBMITTED: 'Resubmitted',
  WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled',
  ESCALATED: 'Escalated',
  DELEGATED: 'Delegated',
  SYSTEM: 'System note',
};

function Timeline({ events }: { events: AuditEventDto[] }) {
  if (events.length === 0) {
    return <p className="py-6 text-center text-small text-faint">Nothing has happened yet.</p>;
  }

  return (
    <ol className="grid">
      {events.map((event, index) => {
        const Icon = EVENT_ICON[event.type];
        return (
          <li key={event.id} className="relative flex gap-3 pb-3 last:pb-0">
            {index < events.length - 1 ? (
              <span aria-hidden="true" className="absolute top-8 bottom-0 left-3.5 border-l-2 border-line-2" />
            ) : null}
            <span
              aria-hidden="true"
              className={cn('z-10 grid size-7 shrink-0 place-items-center rounded-full', EVENT_TONE[event.type])}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <p className="text-small text-ink-2">
                  <span className="font-semibold text-ink">{EVENT_WORD[event.type]}</span> · {event.message}
                </p>
                <time dateTime={event.at} title={formatDateTime(event.at)} className="text-small whitespace-nowrap text-faint">
                  {formatRelative(event.at)}
                </time>
              </div>
              {event.onBehalfOf ? (
                <p className="mt-0.5 inline-flex rounded-full bg-sent-soft px-1.5 text-label font-semibold text-sent">
                  on behalf of {event.onBehalfOf}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const DECISION_TYPES: AuditEventType[] = ['APPROVED', 'REJECTED', 'SENT_BACK', 'WITHDRAWN', 'CANCELLED'];
const SYSTEM_TYPES: AuditEventType[] = ['SYSTEM', 'ESCALATED'];

export function RequestHistory({ events, className }: { events: AuditEventDto[]; className?: string }) {
  const decisions = events.filter((event) => DECISION_TYPES.includes(event.type));
  const system = events.filter((event) => SYSTEM_TYPES.includes(event.type));

  return (
    <Tabs defaultValue="all" className={className}>
      <TabsList aria-label="Filter history">
        <TabsTrigger value="all">All</TabsTrigger>
        <TabsTrigger value="decisions">Decisions</TabsTrigger>
        <TabsTrigger value="system">System</TabsTrigger>
      </TabsList>
      <TabsContent value="all">
        <Timeline events={events} />
      </TabsContent>
      <TabsContent value="decisions">
        <Timeline events={decisions} />
      </TabsContent>
      <TabsContent value="system">
        <Timeline events={system} />
      </TabsContent>
    </Tabs>
  );
}
