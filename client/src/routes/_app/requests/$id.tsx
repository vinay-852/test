import { useQuery } from '@tanstack/react-query';
import { zodValidator } from '@tanstack/zod-adapter';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Ban, CalendarDays, CircleCheck, PencilLine, RotateCcw, Undo2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { objectId, type AuditEventDto, type RequestDetailDto } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { SlaRing } from '@/components/molecules/SlaRing';
import { ApprovalStepper } from '@/components/organisms/ApprovalStepper';
import { RequestHistory } from '@/components/organisms/RequestHistory';
import { ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { Badge, StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { UserAvatar } from '@/components/ui/avatar';
import { requestDetailQueryOptions } from '@/features/requests/api';
import { useCancelRequest, useResubmitRequest, useWithdrawRequest } from '@/features/requests/hooks';
import { apiFetch } from '@/lib/api';
import { dayWord, formatDayRange, formatDateTime, formatMoney } from '@/lib/format';
import { useAuthStore } from '@/stores/auth';

const detailSearch = z.object({ edit: z.coerce.boolean().catch(false).default(false) });

export const Route = createFileRoute('/_app/requests/$id')({
  params: { parse: (params) => z.object({ id: objectId }).parse(params) },
  validateSearch: zodValidator(detailSearch),
  head: () => ({ meta: [{ title: 'Request · Approvelt' }] }),
  component: RequestDetailPage,
});

const TYPE_LABEL: Record<RequestDetailDto['type'], string> = { LEAVE: 'Leave', WFH: 'WFH', EXPENSE: 'Expense' };

const titleOf = (request: RequestDetailDto) =>
  request.type === 'EXPENSE'
    ? `Expense · ${formatMoney(request.amount ?? 0)}`
    : `${TYPE_LABEL[request.type]} · ${formatDayRange(request.dates.from, request.dates.to)}`;

function RequestDetailPage() {
  const { id } = Route.useParams();
  const { edit } = Route.useSearch();
  const role = useAuthStore((state) => state.user?.role);
  const request = useQuery(requestDetailQueryOptions(id));
  const history = useQuery({
    queryKey: ['requests', id, 'history'],
    queryFn: () => apiFetch<{ items: AuditEventDto[] }>(`/audit/${id}`),
    retry: false,
  });

  const withdraw = useWithdrawRequest(id);
  const cancel = useCancelRequest(id);
  const resubmit = useResubmitRequest(id);
  const [confirm, setConfirm] = useState<'withdraw' | 'cancel' | null>(null);

  if (request.isPending) {
    return (
      <>
        <PageHeader breadcrumb="My Requests" title="Loading request…" />
        <SkeletonList rows={5} label="Loading the request" />
      </>
    );
  }

  if (request.isError || !request.data) {
    return (
      <>
        <PageHeader breadcrumb="My Requests" title="Request" />
        <ErrorState error={request.error} onRetry={() => void request.refetch()} />
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/requests">Back to my requests</Link>
          </Button>
        </div>
      </>
    );
  }

  const data = request.data;
  const isOversight = role === 'HR' || role === 'ADMIN';
  const canWithdraw = data.canWithdraw && !isOversight;
  const canCancel = data.canCancel && !isOversight;
  const canEdit = data.canEdit && !isOversight;

  return (
    <>
      <PageHeader
        breadcrumb={`My Requests › #${data.id.slice(-4)}`}
        title={titleOf(data)}
        description={data.reason}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={data.status} />
            {canWithdraw ? (
              <Button variant="secondary" onClick={() => setConfirm('withdraw')}>
                <Undo2 aria-hidden="true" />
                Withdraw
              </Button>
            ) : null}
            {canCancel ? (
              <Button variant="secondary" onClick={() => setConfirm('cancel')}>
                <Ban aria-hidden="true" />
                Cancel leave
              </Button>
            ) : null}
          </div>
        }
      />

      {edit && canEdit ? (
        <Card className="mb-4 border-sent/30 bg-sent-soft/40">
          <div className="flex flex-wrap items-center gap-3">
            <RotateCcw aria-hidden="true" className="size-4 text-sent" />
            <p className="text-body text-ink-2">
              This request was sent back. Editing it restarts approval from step 1.
            </p>
            <Button
              variant="primary"
              size="sm"
              className="ml-auto"
              loading={resubmit.isPending}
              onClick={() => resubmit.mutate({ ...data.dates, type: data.type, category: data.category ?? undefined, reason: data.reason } as never)}
            >
              Resubmit
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-title font-semibold text-ink">Request details</h2>
            <span className="text-small text-faint">#{data.id.slice(-4)}</span>
          </div>
          <dl className="grid gap-2.5 text-body">
            <div className="grid grid-cols-[130px_1fr] items-center gap-3">
              <dt className="text-muted">Requested by</dt>
              <dd className="flex items-center gap-2">
                <UserAvatar name={data.requester.name} className="size-6" />
                <span className="font-semibold text-ink">{data.requester.name}</span>
              </dd>
            </div>
            <div className="grid grid-cols-[130px_1fr] items-center gap-3">
              <dt className="text-muted">Type</dt>
              <dd className="flex items-center gap-2">
                <TypeBadge type={data.type} />
                {data.category ? <span className="text-ink-2">{data.category}</span> : null}
              </dd>
            </div>
            <div className="grid grid-cols-[130px_1fr] gap-3">
              <dt className="text-muted">Dates</dt>
              <dd className="text-ink">
                <span className="font-semibold">{formatDayRange(data.dates.from, data.dates.to)}</span>
                {data.type === 'EXPENSE' ? null : (
                  <span className="text-muted"> · {dayWord(data.dates.workingDays)}</span>
                )}
              </dd>
            </div>
            {data.type === 'EXPENSE' ? (
              <div className="grid grid-cols-[130px_1fr] gap-3">
                <dt className="text-muted">Amount</dt>
                <dd className="font-semibold text-ink">{formatMoney(data.amount ?? 0)}</dd>
              </div>
            ) : null}
            <div className="grid grid-cols-[130px_1fr] gap-3">
              <dt className="text-muted">Reason</dt>
              <dd className="text-ink">{data.reason}</dd>
            </div>
            <div className="grid grid-cols-[130px_1fr] gap-3">
              <dt className="text-muted">Balance impact</dt>
              <dd className="text-ink">{data.balanceImpact}</dd>
            </div>
            <div className="grid grid-cols-[130px_1fr] gap-3">
              <dt className="text-muted">Raised</dt>
              <dd className="text-ink">{formatDateTime(data.raisedAt)}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-title font-semibold text-ink">History</h2>
            <Badge tone="primary">{history.data?.items.length ?? 0} events</Badge>
          </div>
          {history.isPending ? (
            <SkeletonList rows={3} label="Loading history" />
          ) : history.isError ? (
            <ErrorState error={history.error} onRetry={() => void history.refetch()} className="border-0" />
          ) : (
            <RequestHistory events={history.data?.items ?? []} />
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title font-semibold text-ink">Approval chain</h2>
          <div className="flex items-center gap-2 text-small text-faint">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            Step {data.currentStep.index} of {data.currentStep.total}
            <SlaRing dueAt={data.currentStep.dueAt} timeoutHours={data.currentStep.timeoutHours} size={28} />
          </div>
        </div>
        <ApprovalStepper request={data} />
      </Card>

      <p className="mt-4 flex items-center gap-1.5 text-small text-faint">
        <UserRound aria-hidden="true" className="size-3.5" />
        {isOversight ? 'You can read every request; only the current approver can act.' : 'Only the current approver can act on this request.'}
      </p>

      <Dialog open={confirm !== null} onOpenChange={(open) => setConfirm(open ? confirm : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm === 'cancel' ? 'Cancel this approved leave?' : 'Withdraw this request?'}</DialogTitle>
            <DialogDescription>
              {confirm === 'cancel'
                ? 'Cancelling returns the days to your balance. This cannot be undone.'
                : 'Your approvers will no longer see it. A new request can be raised at any time.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Keep it</Button>
            </DialogClose>
            {confirm === 'cancel' ? (
              <Button
                variant="danger"
                loading={cancel.isPending}
                onClick={() => {
                  cancel.mutate();
                  setConfirm(null);
                }}
              >
                <CircleCheck aria-hidden="true" />
                Cancel leave
              </Button>
            ) : (
              <Button
                variant="danger"
                loading={withdraw.isPending}
                onClick={() => {
                  withdraw.mutate();
                  setConfirm(null);
                }}
              >
                <PencilLine aria-hidden="true" />
                Withdraw
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
