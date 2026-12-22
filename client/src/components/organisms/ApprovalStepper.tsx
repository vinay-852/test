import { CheckCircle2, Circle, CircleSlash, Plane, RotateCcw, XCircle } from 'lucide-react';
import type { RequestDetailDto, RequestStepDto } from '@approveit/shared';
import { SlaRing } from '@/components/molecules/SlaRing';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

type NodeState = 'done' | 'current' | 'muted' | 'escalated' | 'sent' | 'rejected' | 'skipped';

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

function stateOf(step: RequestStepDto, isCurrent: boolean): NodeState {
  if (step.status === 'APPROVED') return 'done';
  if (step.status === 'REJECTED') return 'rejected';
  if (step.status === 'SENT_BACK') return 'sent';
  if (step.status === 'ESCALATED') return 'escalated';
  if (step.status === 'SKIPPED') return 'skipped';
  return isCurrent ? 'current' : 'muted';
}

const NODE_STYLE: Record<NodeState, string> = {
  done: 'border-approved bg-approved-soft text-approved',
  current: 'border-primary-500 bg-primary-50 text-primary-600',
  muted: 'border-line bg-surface text-faint',
  escalated: 'border-escalated bg-escalated-soft text-escalated',
  sent: 'border-sent bg-sent-soft text-sent',
  rejected: 'border-rejected bg-rejected-soft text-rejected',
  skipped: 'border-line bg-surface-100 text-faint',
};

const STATE_WORD: Record<NodeState, string> = {
  done: 'Approved',
  current: 'Waiting',
  muted: 'Upcoming',
  escalated: 'Escalated',
  sent: 'Sent back',
  rejected: 'Rejected',
  skipped: 'Skipped',
};

function NodeGlyph({ state, label }: { state: NodeState; label: string }) {
  if (state === 'done') return <CheckCircle2 className="size-3.5" aria-hidden="true" />;
  if (state === 'rejected') return <XCircle className="size-3.5" aria-hidden="true" />;
  if (state === 'sent') return <RotateCcw className="size-3.5" aria-hidden="true" />;
  if (state === 'skipped') return <CircleSlash className="size-3.5" aria-hidden="true" />;
  if (state === 'muted') return <Circle className="size-3.5" aria-hidden="true" />;
  return <span className="text-[9px] font-bold">{label}</span>;
}

export interface ApprovalStepperProps {
  request: RequestDetailDto;
  className?: string;
}

/**
 * Horizontal chain on desktop, vertical below 768 px. Each node states its
 * status in words as well as colour and carries `aria-current="step"` when it
 * is the step the request is waiting on.
 */
export function ApprovalStepper({ request, className }: ApprovalStepperProps) {
  const waiting = request.status === 'PENDING' || request.status === 'ESCALATED';

  const steps: { key: string; state: NodeState; name: string; sub: string; current: boolean; sla?: boolean }[] = [
    {
      key: 'raised',
      state: 'done',
      name: 'Requested',
      sub: `${request.requester.name} · ${formatDateTime(request.raisedAt)}`,
      current: false,
    },
    ...request.steps.map((step) => {
      const isCurrent = waiting && step.index === request.currentStep.index;
      const state = stateOf(step, isCurrent);
      const who = step.approver ? step.approver.name : step.role === 'HR' ? 'HR approver' : 'Reporting manager';
      const via = step.onBehalfOf ? ` for ${step.onBehalfOf}` : '';
      const timeout = `${request.currentStep.timeoutHours} ${request.currentStep.timeoutHours === 1 ? 'hour' : 'hours'} to respond`;
      const sub = step.actedAt
        ? formatRelative(step.actedAt)
        : isCurrent
          ? `${STATE_WORD[state]} · ${timeout}`
          : STATE_WORD[state];
      return {
        key: `step-${step.index}`,
        state,
        name: `Step ${step.index} · ${step.role === 'HR' ? 'HR' : 'Manager'}${step.actedAt ? ` · ${STATE_WORD[state]}` : ''}`,
        sub: `${who}${via} · ${sub}`,
        current: isCurrent,
        sla: isCurrent && Boolean(request.currentStep.dueAt),
      };
    }),
    {
      key: 'final',
      state:
        request.status === 'APPROVED'
          ? 'done'
          : request.status === 'REJECTED'
            ? 'rejected'
            : request.status === 'SENT_BACK'
              ? 'sent'
              : 'muted',
      name: 'Approved',
      sub:
        request.status === 'APPROVED'
          ? request.balanceImpact
          : request.status === 'REJECTED'
            ? 'Rejected'
            : request.status === 'SENT_BACK'
              ? 'Waiting for the requester'
              : request.type === 'LEAVE'
                ? 'Balance deducted once'
                : 'No balance involved',
      current: false,
    },
  ];

  return (
    <div className={className}>
      <ol className="grid gap-0 md:grid-cols-[repeat(auto-fit,minmax(0,1fr))] md:items-start">
        {steps.map((step, position) => (
          <li
            key={step.key}
            aria-current={step.current ? 'step' : undefined}
            className="relative flex gap-3 pb-4 md:flex-col md:items-center md:gap-1.5 md:pb-0 md:text-center"
          >
            {position < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-8 left-[15px] h-full border-l-2 md:top-4 md:left-1/2 md:h-0 md:w-full md:border-t-2 md:border-l-0',
                  step.state === 'done'
                    ? 'border-approved/60 md:border-approved/60'
                    : step.state === 'rejected'
                      ? 'border-rejected/60'
                      : 'border-dashed border-line',
                )}
              />
            ) : null}

            {step.sla && request.currentStep.dueAt ? (
              <SlaRing
                dueAt={request.currentStep.dueAt}
                timeoutHours={request.currentStep.timeoutHours}
                size={32}
                className="z-10"
              />
            ) : (
              <span
                className={cn(
                  'z-10 grid size-8 shrink-0 place-items-center rounded-full border-2',
                  NODE_STYLE[step.state],
                )}
              >
                {step.key === 'raised' ? (
                  <Plane className="size-3.5" aria-hidden="true" />
                ) : (
                  <NodeGlyph state={step.state} label={initials(step.sub)} />
                )}
              </span>
            )}

            <div className="min-w-0 md:order-2 md:px-1">
              <p className="text-small font-semibold text-ink">{step.name}</p>
              <p className="text-small leading-snug text-faint">{step.sub}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
