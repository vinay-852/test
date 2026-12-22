import { Check, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import type { ManagerRequestDto, ManagerRequestStatus } from '@approveit/shared';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { Field } from '@/components/ui/field';
import { SkeletonList } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiClientError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDecideManagerRequest, useManagerRequests } from './hooks';

const STATUS_TONE: Record<ManagerRequestStatus, 'pending' | 'approved' | 'rejected'> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

const STATUS_LABEL: Record<ManagerRequestStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

interface DecideDialogProps {
  request: ManagerRequestDto | null;
  action: 'APPROVE' | 'REJECT';
  onClose: () => void;
}

function DecideDialog({ request, action, onClose }: DecideDialogProps) {
  const decide = useDecideManagerRequest();
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const approving = action === 'APPROVE';

  const submit = () => {
    if (!request) return;
    if (!approving && comment.trim().length === 0) {
      setError('A comment is required');
      return;
    }
    setError(null);
    decide.mutate(
      { id: request.id, input: { action, comment: comment.trim() || undefined, version: 0 } },
      {
        onSuccess: onClose,
        onError: (cause) =>
          setError(cause instanceof ApiClientError ? cause.message : 'Could not decide the request.'),
      },
    );
  };

  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full',
                approving ? 'bg-approved-soft text-approved' : 'bg-rejected-soft text-rejected',
              )}
            >
              {approving ? <Check className="size-4" /> : <X className="size-4" />}
            </span>
            <div>
              <DialogTitle>{approving ? 'Approve this request?' : 'Reject this request?'}</DialogTitle>
              <DialogDescription>
                {approving
                  ? `${request?.employee.name} will report to ${request?.requestedManager.name}. Both are notified.`
                  : 'The employee is notified with your comment.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {request ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-body">
            <UserAvatar name={request.employee.name} className="size-5" />
            <b className="font-semibold text-ink">{request.employee.name}</b>
            <span aria-hidden="true">→</span>
            <UserAvatar name={request.requestedManager.name} className="size-5" />
            <b className="font-semibold text-ink">{request.requestedManager.name}</b>
          </div>
        ) : null}

        <div className="mt-3">
          <Field
            id="manager-request-comment"
            label={approving ? 'Optional comment' : 'Comment · required'}
            required={!approving}
            error={error ?? undefined}
          >
            <textarea
              id="manager-request-comment"
              rows={3}
              maxLength={300}
              value={comment}
              placeholder={approving ? 'Anything to note…' : 'Explain the decision…'}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'manager-request-comment-error' : undefined}
              onChange={(event) => {
                setComment(event.target.value);
                if (error && event.target.value.trim()) setError(null);
              }}
              className="w-full resize-none rounded-md border border-line bg-surface px-3 py-2 text-body text-ink shadow-e1 placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft"
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={approving ? 'primary' : 'danger'}
            loading={decide.isPending}
            onClick={submit}
          >
            {approving ? 'Approve' : 'Reject'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The Admin queue for manager requests (FR-10). */
export function ManagerRequests() {
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const [page, setPage] = useState(1);
  const [decision, setDecision] = useState<{ request: ManagerRequestDto; action: 'APPROVE' | 'REJECT' } | null>(
    null,
  );

  const query = {
    page,
    pageSize: 20,
    ...(tab === 'pending' ? { status: 'PENDING' as const } : {}),
  };
  const list = useManagerRequests(query);
  const items = (list.data?.items ?? []).filter((item) =>
    tab === 'pending' ? item.status === 'PENDING' : item.status !== 'PENDING',
  );
  const counts = list.data?.counts ?? { pending: 0, decided: 0 };
  const total = tab === 'pending' ? counts.pending : counts.decided;
  const pageCount = Math.max(1, Math.ceil(total / 20));

  return (
    <>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as 'pending' | 'decided');
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="pending">
            Pending{' '}
            <Badge tone="pending" className="ml-1.5">
              {counts.pending}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="decided">Decided</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mt-4 grid gap-2.5">
        {list.isPending ? (
          <Card>
            <SkeletonList rows={3} label="Loading manager requests" />
          </Card>
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : items.length === 0 ? (
          <Card>
            <EmptyState
              variant="no-data"
              title={tab === 'pending' ? 'Nothing waiting' : 'Nothing decided yet'}
              description={
                tab === 'pending'
                  ? 'Manager requests from employees appear here.'
                  : 'Decided requests stay here for reference.'
              }
            />
          </Card>
        ) : (
          items.map((request) => (
            <Card key={request.id} className="p-3 sm:p-4">
              <div className="flex flex-wrap items-center gap-3">
                <UserAvatar name={request.employee.name} />
                <div className="min-w-0">
                  <p className="text-body font-semibold text-ink">{request.employee.name}</p>
                  <p className="text-small text-faint">{formatDateTime(request.createdAt)}</p>
                </div>

                <div className="text-center">
                  <p className="text-[10px] font-bold tracking-wide text-faint uppercase">Now</p>
                  <p className="text-body text-muted">{request.currentManager?.name ?? 'Not assigned'}</p>
                </div>
                <span aria-hidden="true" className="text-faint">
                  →
                </span>
                <div className="text-center">
                  <p className="text-[10px] font-bold tracking-wide text-faint uppercase">Requested</p>
                  <p className="text-body font-semibold text-ink">{request.requestedManager.name}</p>
                </div>

                <p className="min-w-0 flex-1 text-small text-muted">“{request.reason}”</p>

                {request.status === 'PENDING' ? (
                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      className="min-h-9"
                      onClick={() => setDecision({ request, action: 'REJECT' })}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="min-h-9"
                      onClick={() => setDecision({ request, action: 'APPROVE' })}
                    >
                      <Check aria-hidden="true" />
                      Approve
                    </Button>
                  </div>
                ) : (
                  <div className="text-right">
                    <Badge tone={STATUS_TONE[request.status]} dot>
                      {STATUS_LABEL[request.status]}
                    </Badge>
                    <p className="mt-1 text-small text-faint">
                      {request.decidedBy?.name ?? 'An Admin'}
                      {request.decidedAt
                        ? ` · ${formatDistanceToNowStrict(new Date(request.decidedAt), { addSuffix: true })}`
                        : ''}
                    </p>
                  </div>
                )}
              </div>

              {request.status === 'REJECTED' && request.decisionComment ? (
                <p className="mt-2 text-small text-faint">“{request.decisionComment}”</p>
              ) : null}
            </Card>
          ))
        )}
      </div>

      {requestWarning(items)}

      {pageCount > 1 ? (
        <nav aria-label="Manager request pages" className="mt-3 flex items-center justify-center gap-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-small text-faint">
            Page {page} of {pageCount}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}

      {decision ? (
        <DecideDialog
          request={decision.request}
          action={decision.action}
          onClose={() => setDecision(null)}
        />
      ) : null}
    </>
  );
}

/** One clear warning about the side effect of approving, when somebody already reports. */
function requestWarning(items: ManagerRequestDto[]) {
  const withManager = items.find((item) => item.status === 'PENDING' && item.currentManager);
  if (!withManager) return null;
  return (
    <p className="mt-3 flex items-start gap-2 rounded-md border border-pending/30 bg-pending-soft px-3 py-2 text-small text-pending">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        <b className="font-semibold">{withManager.employee.name} currently reports to {withManager.currentManager?.name}.</b>{' '}
        Approving changes the manager for new requests only; requests already in progress stay with their
        current approver.
      </span>
    </p>
  );
}