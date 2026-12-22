import { CheckCircle2, HeartHandshake, Plane, User } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PathPreviewStep, RequestType } from '@approveit/shared';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface NodeProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  chip?: string | null;
  muted?: boolean;
  last?: boolean;
}

function PreviewNode({ icon, title, subtitle, chip, muted, last }: NodeProps) {
  return (
    <li className="relative flex gap-2.5 pl-4">
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-1 left-0 grid size-5 -translate-x-1/2 place-items-center rounded-full border-2 bg-surface',
          muted ? 'border-line text-faint' : 'border-approved text-approved',
        )}
      >
        {icon}
      </span>
      {!last ? (
        <span aria-hidden="true" className="absolute top-6 bottom-0 left-0 border-l-2 border-line-2" />
      ) : null}
      <div className={cn('min-w-0 pb-3', last && 'pb-0')}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('text-body font-semibold', muted ? 'text-muted' : 'text-ink')}>{title}</span>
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

export interface PathPreviewProps {
  type: RequestType;
  workingDays: number;
  amount: number;
  /** The steps as computed by the server, including the skipped ones. */
  steps: PathPreviewStep[];
  className?: string;
}

/**
 * "Path summary" — the same chain the server would build for a sample request.
 * Skipped steps stay visible, struck through, so nothing disappears silently.
 */
export function PathPreview({ type, workingDays, amount, steps, className }: PathPreviewProps) {
  const measure =
    type === 'EXPENSE'
      ? `₹${amount.toLocaleString('en-IN')}`
      : `${workingDays} working day${workingDays === 1 ? '' : 's'}`;
  const running = steps.filter((step) => !step.skipped);

  return (
    <Card className={cn('max-w-[420px]', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h2 className="text-title font-semibold text-ink">Path summary</h2>
        <span className="text-small text-faint">for {measure}</span>
      </div>

      <ol className="text-body">
        <PreviewNode
          icon={<Plane className="size-2.5" />}
          title="Raised"
          subtitle={type === 'EXPENSE' ? `Claim of ${measure}` : `Request for ${measure}`}
        />
        {steps.length === 0 ? (
          <PreviewNode icon={<User className="size-2.5" />} title="No steps" subtitle="Add a step to build the chain" muted />
        ) : null}
        {steps.map((step, position) => (
          <PreviewNode
            key={step.index}
            icon={step.role === 'HR' ? <HeartHandshake className="size-2.5" /> : <User className="size-2.5" />}
            title={`Step ${step.index} · ${step.role === 'HR' ? 'HR' : 'Reporting manager'}`}
            subtitle={step.skipped ? `Skipped · ${step.timeoutHours} h` : `Escalates after ${step.timeoutHours} h`}
            chip={step.reason}
            muted={step.skipped}
            last={position === steps.length - 1}
          />
        ))}
        <PreviewNode
          icon={<CheckCircle2 className="size-2.5" />}
          title="Approved"
          subtitle={type === 'LEAVE' ? 'Balance deducted once' : 'Request closed'}
          muted
          last
        />
      </ol>

      <p className="mt-3 rounded-[10px] bg-primary-50 px-3 py-2 text-small text-primary-700">
        {running.length} step{running.length === 1 ? '' : 's'} for this request
        {steps.length !== running.length ? ` · ${steps.length - running.length} skipped` : ''}
      </p>
    </Card>
  );
}
