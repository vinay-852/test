import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { format, parseISO } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { AuditEventDto, DecisionAction } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { ApproverActionBar, viewerOf } from '@/features/approvals/ApproverActionBar';
import { AuditTimeline } from '@/features/approvals/AuditTimeline';
import { ConflictDialog } from '@/features/approvals/ConflictDialog';
import { DecisionDialogs } from '@/features/approvals/DecisionDialogs';
import { RequesterContext } from '@/features/approvals/RequesterContext';
import { SlaRing } from '@/features/approvals/SlaRing';
import { approvalKeys } from '@/features/approvals/api';
import { conflictFrom, useApproverView, useDecision, type ConflictInfo } from '@/features/approvals/hooks';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

export const Route = createFileRoute('/_app/inbox/$id')({
  head: () => ({ meta: [{ title: 'Review request · Approvelt' }] }),
  component: ApproverDetailPage,
});

const day = (iso: string) => {
  try {
    return format(parseISO(iso), 'EEE d MMM yyyy');
  } catch {
    return iso;
  }
};

const stamp = (iso: string) => {
  try {
    return format(parseISO(iso), 'd MMM yyyy, HH:mm');
  } catch {
    return iso;
  }
};

function ApproverDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { data, isPending, isError, error } = useApproverView(id);
  const decision = useDecision(id);
  const [dialog, setDialog] = useState<DecisionAction | null>(null);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);

  const history = useQuery({
    queryKey: [...approvalKeys.approverView(id), 'history'],
    queryFn: () => apiFetch<{ items: AuditEventDto[] }>(`/audit/${id}`),
    retry: false,
  });

  if (isPending) return <Spinner label="Loading the request" />;
  if (isError || !data) {
    return (
      <Card className="py-10 text-center">
        <p className="text-title font-semibold text-ink">Request not found</p>
        <p className="mt-0.5 text-small text-faint">
          {error instanceof Error ? error.message : 'It may have been removed, or the link is wrong.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" asChild>
          <Link to="/inbox">Back to the inbox</Link>
        </Button>
      </Card>
    );
  }

  const { request, context, dueAt, timeoutHours, onBehalfOf, version } = data;
  const viewer = user ? viewerOf(request, user) : 'OVERSIGHT';
  const currentStep = request.steps.find((step) => step.index === request.currentStep.index);
  const previousStepLabel = currentStep
    ? `Step ${currentStep.index} · ${currentStep.approver?.name ?? currentStep.role}`
    : `Step ${request.currentStep.index}`;
  const currentStepLabel = `Step ${request.currentStep.index} · ${request.currentStep.approver?.name ?? 'HR'}`;
  const requestLabel = `${request.requester.name} · ${request.type === 'LEAVE' ? 'Leave' : request.type === 'WFH' ? 'WFH' : 'Expense'} ${day(request.dates.from)} – ${day(request.dates.to)}`;

  const submit = (input: { action: DecisionAction; comment?: string }) => {
    decision.mutate(
      { ...input, version },
      {
        onSuccess: (fresh) => {
          setDialog(null);
          toast.success(
            fresh.status === 'APPROVED'
              ? 'Request approved'
              : fresh.status === 'REJECTED'
                ? 'Request rejected'
                : fresh.status === 'SENT_BACK'
                  ? 'Sent back to the requester'
                  : 'Approved · moved to the next step',
          );
        },
        onError: (err) => {
          const info = conflictFrom(err);
          if (info) {
            setDialog(null);
            setConflict(info);
            toast.warning('Conflict detected', { description: 'Request already actioned' });
            return;
          }
          toast.error(err instanceof Error ? err.message : 'Could not save the decision');
        },
      },
    );
  };

  return (
    <>
      <Link
        to="/inbox"
        className="mb-2 inline-flex items-center gap-1 text-small font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Inbox
      </Link>

      {onBehalfOf ? (
        <p className="mb-3 rounded-md border border-sent/30 bg-sent-soft px-3 py-2 text-small text-sent">
          Acting on behalf of {onBehalfOf.name}. Your decision is recorded as “on behalf of”.
        </p>
      ) : null}

      <PageHeader
        title={`${request.type === 'LEAVE' ? 'Leave' : request.type === 'WFH' ? 'WFH' : 'Expense'} · ${day(request.dates.from)} – ${day(request.dates.to)}`}
        breadcrumb={`Inbox › #${request.id.slice(-4)}`}
        action={
          <div className="hidden md:block">
            <ApproverActionBar
              request={request}
              viewer={viewer}
              onBehalfOf={onBehalfOf}
              onDecision={setDialog}
            />
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={request.status} />
        <TypeBadge type={request.type} />
        <SlaRing dueAt={dueAt} timeoutHours={timeoutHours} size={28} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-title font-semibold text-ink">Request details</h2>
            <span className="text-small text-faint">#{request.id.slice(-4)}</span>
          </div>
          <dl className="grid gap-2 text-body">
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Requested by</dt>
              <dd className="flex items-center gap-1.5">
                <strong className="text-ink">{request.requester.name}</strong>
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Type</dt>
              <dd>
                <TypeBadge type={request.type} />
                {request.category ? <span className="ml-1.5 text-ink-2">{request.category}</span> : null}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Dates</dt>
              <dd className="text-ink-2">
                <strong className="text-ink">
                  {day(request.dates.from)} – {day(request.dates.to)}
                </strong>{' '}
                · {request.dates.workingDays} working days
              </dd>
            </div>
            {request.amount != null ? (
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-faint">Amount</dt>
                <dd className="text-ink">₹{request.amount.toLocaleString('en-IN')}</dd>
              </div>
            ) : null}
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Reason</dt>
              <dd className="text-ink-2">{request.reason}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Balance impact</dt>
              <dd className="text-ink-2">{request.balanceImpact}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-32 shrink-0 text-faint">Raised</dt>
              <dd className="text-ink-2">{stamp(request.raisedAt)}</dd>
            </div>
          </dl>
        </Card>

        <div className="grid gap-4">
          <RequesterContext context={context} />
          <Card>
            <h2 className="mb-2.5 text-title font-semibold text-ink">History</h2>
            <AuditTimeline events={history.data?.items ?? []} />
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-title font-semibold text-ink">Approval chain</h2>
          <span className="text-small text-faint">
            Step {request.currentStep.index} of {request.currentStep.total}
          </span>
        </div>
        <ol className="grid gap-2">
          {request.steps.map((step) => (
            <li
              key={step.index}
              className="flex items-center gap-2.5 rounded-lg border border-line-2 px-2.5 py-2"
            >
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-100 text-label font-bold text-muted"
              >
                {step.index}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ink">
                  Step {step.index} · {step.role === 'HR' ? 'HR' : 'Reporting manager'}
                </p>
                <p className="text-small text-faint">
                  {step.approver?.name ?? 'Unassigned'}
                  {step.onBehalfOf ? ` · for ${step.onBehalfOf}` : ''}
                  {step.actedAt ? ` · ${stamp(step.actedAt)}` : ''}
                </p>
              </div>
              <span className="rounded-full bg-surface-200 px-2 py-0.5 text-label font-semibold text-ink-2">
                {step.status}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {/* Mobile: sticky action bar */}
      <div className="sticky bottom-0 z-30 -mx-4 mt-4 border-t border-line bg-surface/95 px-4 py-2.5 backdrop-blur md:hidden">
        <ApproverActionBar
          request={request}
          viewer={viewer}
          onBehalfOf={onBehalfOf}
          compact
          onDecision={setDialog}
        />
      </div>

      <DecisionDialogs
        open={dialog}
        requestLabel={requestLabel}
        pending={decision.isPending}
        onOpenChange={setDialog}
        onSubmit={submit}
      />

      <ConflictDialog
        conflict={conflict}
        previousStep={previousStepLabel}
        currentStep={currentStepLabel}
        onClose={() => setConflict(null)}
        onViewLatest={() => {
          setConflict(null);
          void navigate({ to: '/inbox/$id', params: { id }, replace: true });
        }}
      />

      <p className="sr-only" aria-live="polite">
        {decision.isPending ? 'Saving your decision' : ''}
      </p>
    </>
  );
}
