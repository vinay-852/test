import { CheckCircle2, HeartHandshake, Plane, Send, User, type LucideIcon } from 'lucide-react';
import type { RequestType } from '@approveit/shared';
import { Card } from '@/components/ui/card';
import type { PathStep } from '@/lib/approvalPath';
import { dayWord, formatDayRange, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

const TYPE_ICON: Record<RequestType, LucideIcon> = {
  LEAVE: Plane,
  WFH: User,
  EXPENSE: Send,
};

interface NodeProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  state?: 'done' | 'escalated' | 'muted';
  chip?: string;
  last?: boolean;
}

function PreviewNode({ icon: Icon, title, subtitle, state = 'done', chip, last }: NodeProps) {
  return (
    <li className="relative flex gap-2.5 pl-4">
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-1 left-0 grid size-5 -translate-x-1/2 place-items-center rounded-full border-2 bg-surface',
          state === 'escalated'
            ? 'border-escalated text-escalated'
            : state === 'muted'
              ? 'border-line text-faint'
              : 'border-approved text-approved',
        )}
      >
        <Icon className="size-2.5" />
      </span>
      {!last ? (
        <span aria-hidden="true" className="absolute top-6 bottom-0 left-0 border-l-2 border-line-2" />
      ) : null}
      <div className={cn('min-w-0 pb-3', last && 'pb-0')}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-body font-semibold text-ink">{title}</span>
          {chip ? (
            <span className="rounded-full bg-escalated-soft px-1.5 py-0.5 text-label font-semibold text-escalated">
              {chip}
            </span>
          ) : null}
        </div>
        <p className="text-small text-faint">{subtitle}</p>
      </div>
    </li>
  );
}

export interface ApprovalPathPreviewProps {
  type: RequestType;
  requesterName: string;
  steps: PathStep[];
  hasManager: boolean;
  managerName?: string | null;
  dates?: { from: string; to: string; workingDays: number };
  amount?: number | null;
  className?: string;
}

/** "This request will go through" card shown beside the new-request form. */
export function ApprovalPathPreview({
  type,
  requesterName,
  steps,
  hasManager,
  managerName,
  dates,
  amount,
  className,
}: ApprovalPathPreviewProps) {
  const TypeIcon = TYPE_ICON[type];
  const summary =
    type === 'EXPENSE'
      ? `Raises the claim · ${formatMoney(amount ?? 0)}`
      : dates && dates.from
        ? `Raises the request · ${formatDayRange(dates.from, dates.to)}`
        : 'Raises the request';

  return (
    <Card className={cn('max-w-[420px]', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h2 className="text-title font-semibold text-ink">This request will go through</h2>
        <span className="text-small text-faint">⟳ updated just now</span>
      </div>

      {!hasManager ? (
        <p role="status" className="rounded-lg bg-rejected-soft px-3 py-2 text-small text-rejected">
          No reporting manager yet — requests cannot be routed until an Admin assigns one.
        </p>
      ) : (
        <>
          <ol className="text-body">
            <PreviewNode icon={TypeIcon} title={requesterName} subtitle={summary} />
            {steps.map((step, position) => (
              <PreviewNode
                key={step.index}
                icon={step.role === 'HR' ? HeartHandshake : User}
                title={`Step ${step.index} · ${step.role === 'HR' ? 'HR' : (managerName ?? 'Reporting manager')}`}
                subtitle={
                  step.role === 'HR'
                    ? `Escalates after ${step.timeoutHours} h`
                    : `Reporting manager · ${step.timeoutHours} h`
                }
                state={step.addedBecause ? 'escalated' : 'done'}
                chip={step.addedBecause ?? undefined}
                last={position === steps.length - 1}
              />
            ))}
            <PreviewNode
              icon={CheckCircle2}
              title="Approved"
              subtitle={type === 'LEAVE' ? 'Leave balance is deducted once' : 'Request closed'}
              state="muted"
              last
            />
          </ol>

          <p className="mt-3 rounded-[10px] bg-primary-50 px-3 py-2 text-small text-primary-700">
            {steps.length} step{steps.length === 1 ? '' : 's'} · typical decision time{' '}
            <b className="font-semibold">1–2 working days</b>
          </p>
        </>
      )}

      {type === 'LEAVE' && dates ? (
        <p className="mt-2 text-small text-faint">{dayWord(dates.workingDays)} of leave will be held while pending.</p>
      ) : null}
    </Card>
  );
}
