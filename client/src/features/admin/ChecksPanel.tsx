import { CircleAlert, CircleCheck } from 'lucide-react';
import { MAX_WORKFLOW_STEPS } from '@approveit/shared';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface Check {
  id: string;
  label: string;
  ok: boolean;
}

export interface ChecksPanelProps {
  steps: { role?: string | null; timeoutHours?: number | null }[];
  className?: string;
}

/** The three checks the builder makes before it will save (FR-06). */
export function checksFor(steps: ChecksPanelProps['steps']): Check[] {
  const hasStep = steps.length > 0;
  const everyStepHasApprover =
    hasStep && steps.every((step) => step.role === 'MANAGER' || step.role === 'HR');
  const timeoutsSet =
    hasStep &&
    steps.every((step) => Number.isFinite(step.timeoutHours) && (step.timeoutHours ?? 0) >= 1);

  return [
    { id: 'steps', label: 'At least one step', ok: hasStep },
    { id: 'approver', label: 'Every step has an approver', ok: everyStepHasApprover },
    { id: 'timeouts', label: 'Timeouts are set', ok: timeoutsSet },
  ];
}

export const checksPass = (checks: Check[]): boolean => checks.every((check) => check.ok);

/** Checks card shown beside the pipeline. Failures say what to fix, not just that it is wrong. */
export function ChecksPanel({ steps, className }: ChecksPanelProps) {
  const checks = checksFor(steps);
  const overLimit = steps.length > MAX_WORKFLOW_STEPS;

  return (
    <Card className={cn('p-3', className)}>
      <h2 className="mb-2 text-title font-semibold text-ink">Checks</h2>
      <ul className="grid gap-1.5 text-small">
        {checks.map((check) => (
          <li key={check.id} className="flex items-start gap-1.5">
            {check.ok ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-approved" aria-hidden="true" />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-rejected" aria-hidden="true" />
            )}
            <span className={check.ok ? 'text-muted' : 'font-semibold text-rejected'}>{check.label}</span>
          </li>
        ))}
        {overLimit ? (
          <li className="flex items-start gap-1.5">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-rejected" aria-hidden="true" />
            <span className="font-semibold text-rejected">Keep it to {MAX_WORKFLOW_STEPS} steps or fewer</span>
          </li>
        ) : null}
      </ul>
    </Card>
  );
}
