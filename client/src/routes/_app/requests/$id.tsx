import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Ban, CalendarDays, CircleCheck, PencilLine, RotateCcw, Undo2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { objectId, type CreateRequestInput, type RequestDetailDto } from '@approveit/shared';
import { ApprovalStepper } from '@/components/organisms/ApprovalStepper';
import { RequestHistory } from '@/components/organisms/RequestHistory';
import { SlaRing } from '@/components/molecules/SlaRing';
import { Badge, RoleBadge, StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { meQueryOptions } from '@/features/auth/api';
import { DateRangeForm } from '@/features/requests/DateRangeForm';
import { ExpenseForm } from '@/features/requests/ExpenseForm';
import {
  useCancelRequest,
  useRequestDetail,
  useResubmitRequest,
  useWithdrawRequest,
} from '@/features/requests/hooks';
import { ApiClientError } from '@/lib/api';
import { dayWord, formatDayRange, formatDateTime, formatMoney, formatRelative, hoursLeft } from '@/lib/format';

const detailSearch = z.object({ edit: z.coerce.boolean().catch(false).default(false) });

export const Route = createFileRoute('/_app/requests/$id')({
  params: { parse: (params) => z.object({ id: objectId }).parse(params) },
  validateSearch: detailSearch,
  head: () => ({ meta: [{ title: 'Request · Approvelt' }] }),
  component: RequestDetailPage,
});

const titleOf = (request: RequestDetailDto) => {
  const dates = formatDayRange(request.dates.from, request.dates.to);
  if (request.type === 'EXPENSE') return `Expense · ${formatMoney(request.amount ?? 0)}`;
  if (request.type === 'WFH') return `WFH · ${dates}`;
  return `Leave · ${dates}`;
};

const categoryLabel = (request: RequestDetailDto) => {
  if (request.type === 'LEAVE' && request.category) {
    return `${request.category.charAt(0)}${request.category.slice(1).toLowerCase()} leave`;
  }
  if (request.type === 'EXPENSE') return request.category ?? 'Expense';
  return 'Work from home';
};

function RequestDetailPage() {
  const { id } = Route.useParams();
  const { data: request } = useRequestDetail(id);
  const me = useQuery(meQueryOptions);

  const withdraw = useWithdrawRequest(id);
  const cancel = useCancelRequest(id);
  const resubmit = useResubmitRequest(id);

  const [confirm, setConfirm] = useState<'withdraw' | 'cancel' | null>(null);
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const sentBack = request.steps.find((step) => step.status === 'SENT_BACK');
  const waiting = request.status === 'PENDING' || request.status === 'ESCALATED';
  const dueHours = request.currentStep.dueAt ? hoursLeft(request.currentStep.dueAt) : null;

  const onResubmit = (values: CreateRequestInput) => {
    setFormError(null);
    resubmit.mutate(values, {
      onSuccess: () => setEditing(false),
      onError: (error) =>
        setFormError(error instanceof ApiClientError ? error.message : 'Could not resubmit the request.'),
    });
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-small text-faint">
            <Link to="/requests" className="hover:text-ink">
              My Requests
            </Link>{' '}
            › #{request.id.slice(-4)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-h1 font-extrabold tracking-tight text-ink">{titleOf(request)}</h1>
            <StatusBadge status={request.status} />
          </div>
          <p className="mt-0.5 text-small text-faint">
            {categoryLabel(request)} · raised {formatDateTime(request.raisedAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {request.canWithdraw ? (
            <Button variant="secondary" className="min-h-11" onClick={() => setConfirm('withdraw')}>
              <Undo2 aria-hidden="true" /> Withdraw
            </Button>
          ) : null}
          {request.canCancel ? (
            <Button variant="secondary" className="min-h-11" onClick={() => setConfirm('cancel')}>
              <Ban aria-hidden="true" /> Cancel leave
            </Button>
          ) : null}
          {request.canEdit && !editing ? (
            <Button variant="primary" className="min-h-11" onClick={() => setEditing(true)}>
              <PencilLine aria-hidden="true" /> Edit and resubmit
            </Button>
          ) : null}
        </div>
      </div>

      {request.status === 'SENT_BACK' ? (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-sent/30 bg-sent-soft p-4">
          <RotateCcw className="mt-0.5 size-5 shrink-0 text-sent" aria-hidden="true" />
          <div>
            <p className="text-body font-semibold text-sent">
              Sent back by {sentBack?.approver?.name ?? 'the approver'}
              {sentBack?.actedAt ? ` · ${formatDateTime(sentBack.actedAt)}` : ''}
            </p>
            {sentBack?.comment ? <p className="mt-0.5 text-small text-ink-2">“{sentBack.comment}”</p> : null}
            <p className="mt-1 text-small text-muted">
              Resubmitting restarts approval from <b>Step 1</b>. Earlier approvals no longer count.
            </p>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div className="mb-4">
          {formError ? (
            <p
              role="alert"
              className="mb-2 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected"
            >
              {formError}
            </p>
          ) : null}
          {request.type === 'EXPENSE' ? (
            <ExpenseForm
              managerName="Your reporting manager"
              requesterName={request.requester.name}
              initial={{
                dates: request.dates,
                reason: request.reason,
                category: request.category,
                amount: request.amount,
              }}
              submitting={resubmit.isPending}
              submitLabel="Resubmit"
              onSubmit={onResubmit}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <DateRangeForm
              mode={request.type === 'WFH' ? 'WFH' : 'LEAVE'}
              managerName="Your reporting manager"
              requesterName={request.requester.name}
              overlaps={[]}
              initial={{ dates: request.dates, reason: request.reason, category: request.category }}
              submitting={resubmit.isPending}
              submitLabel="Resubmit"
              onSubmit={onResubmit}
              onCancel={() => setEditing(false)}
            />
          )}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-title">Request details</CardTitle>
            <span className="text-small text-faint">#{request.id.slice(-4)}</span>
          </CardHeader>
          <dl className="grid gap-2 text-body">
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Requested by</dt>
              <dd className="flex items-center gap-2 font-semibold text-ink">
                <UserRound className="size-3.5 text-faint" aria-hidden="true" />
                {request.requester.name}
                {me.data?.role ? <RoleBadge role={me.data.role} /> : null}
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Type</dt>
              <dd className="flex items-center gap-2">
                <TypeBadge type={request.type} />
                <span className="text-ink-2">{categoryLabel(request)}</span>
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Dates</dt>
              <dd className="text-ink-2">
                <b className="font-semibold text-ink">{formatDayRange(request.dates.from, request.dates.to)}</b> ·{' '}
                {dayWord(request.dates.workingDays)}
              </dd>
            </div>
            {request.type === 'EXPENSE' ? (
              <div className="flex flex-wrap items-center gap-2">
                <dt className="w-32 shrink-0 text-small text-faint">Amount</dt>
                <dd className="font-semibold text-ink">{formatMoney(request.amount ?? 0)}</dd>
              </div>
            ) : null}
            <div className="flex flex-wrap items-start gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Reason</dt>
              <dd className="text-ink-2">{request.reason}</dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Balance impact</dt>
              <dd className="text-ink-2">{request.balanceImpact}</dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Raised</dt>
              <dd className="text-ink-2">{formatDateTime(request.raisedAt)}</dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-32 shrink-0 text-small text-faint">Updated</dt>
              <dd className="text-ink-2">{formatRelative(request.updatedAt)}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-title">History</CardTitle>
            <Badge tone="neutral">{request.history.length} events</Badge>
          </CardHeader>
          <RequestHistory events={request.history} />
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-title">Approval chain</CardTitle>
          <span className="flex items-center gap-2 text-small text-faint">
            {waiting && dueHours !== null ? (
              <>
                <SlaRing dueAt={request.currentStep.dueAt} timeoutHours={request.currentStep.timeoutHours} size={28} />
                Step {request.currentStep.index} of {request.currentStep.total} · due in {dueHours} h
              </>
            ) : (
              `Step ${request.currentStep.index} of ${request.currentStep.total}`
            )}
          </span>
        </CardHeader>
        <ApprovalStepper request={request} />
      </Card>

      {request.status === 'APPROVED' && request.type === 'LEAVE' ? (
        <p className="mt-3 flex items-center gap-1.5 text-small text-approved">
          <CircleCheck className="size-3.5" aria-hidden="true" />
          {request.canCancel
            ? 'You can cancel this leave until it starts.'
            : 'This leave has started and can no longer be cancelled.'}
        </p>
      ) : null}

      <Dialog open={confirm === 'withdraw'} onOpenChange={(open) => setConfirm(open ? 'withdraw' : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw this request?</DialogTitle>
            <DialogDescription>
              {request.currentStep.approver?.name ?? 'Your approver'} will no longer see it.{' '}
              {request.type === 'LEAVE' ? `${dayWord(request.dates.workingDays)} return to your balance. ` : ''}
              A new request can be raised at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" className="min-h-11">
                Keep request
              </Button>
            </DialogClose>
            <Button variant="danger" className="min-h-11" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirm === 'cancel'} onOpenChange={(open) => setConfirm(open ? 'cancel' : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this approved leave?</DialogTitle>
            <DialogDescription>
              Leave {formatDayRange(request.dates.from, request.dates.to)} was approved. Cancelling returns{' '}
              {dayWord(request.dates.workingDays)} to the balance.
            </DialogDescription>
          </DialogHeader>
          <p className="mt-3 flex items-center gap-1.5 rounded-md bg-surface-100 px-3 py-2 text-small text-muted">
            <CalendarDays className="size-3.5" aria-hidden="true" /> Balance impact: {request.balanceImpact}
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" className="min-h-11">
                Keep leave
              </Button>
            </DialogClose>
            <Button variant="danger" className="min-h-11" loading={cancel.isPending} onClick={() => cancel.mutate()}>
              Cancel leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
