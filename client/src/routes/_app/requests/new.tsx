import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { CircleUserRound, Plane, Receipt, Send, Users } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { REQUEST_TYPES, type CreateRequestInput, type RequestType } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { meQueryOptions } from '@/features/auth/api';
import { DateRangeForm } from '@/features/requests/DateRangeForm';
import { ExpenseForm } from '@/features/requests/ExpenseForm';
import { useCreateRequest, useLeaveBalance, useRequestList } from '@/features/requests/hooks';
import { ApiClientError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

const newRequestSearch = z.object({
  type: z.enum(REQUEST_TYPES).catch('LEAVE').default('LEAVE'),
});

export const Route = createFileRoute('/_app/requests/new')({
  validateSearch: zodValidator(newRequestSearch),
  head: () => ({ meta: [{ title: 'New request · Approvelt' }] }),
  component: NewRequestPage,
});

const TYPE_OPTIONS = [
  { value: 'LEAVE' as const, label: 'Leave', icon: <Plane className="size-3.5" aria-hidden="true" /> },
  { value: 'WFH' as const, label: 'WFH', icon: <CircleUserRound className="size-3.5" aria-hidden="true" /> },
  { value: 'EXPENSE' as const, label: 'Expense', icon: <Receipt className="size-3.5" aria-hidden="true" /> },
];

function NewRequestPage() {
  const { type } = Route.useSearch();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const me = useQuery(meQueryOptions);
  const balance = useLeaveBalance();
  const createRequest = useCreateRequest();
  const [formError, setFormError] = useState<string | null>(null);

  // Existing leave, so the calendar can flag overlaps before submitting.
  const existingLeave = useRequestList({ type: 'LEAVE', pageSize: 100 });
  const overlaps = (existingLeave.data?.items ?? [])
    .filter((item) => item.status === 'APPROVED' || item.status === 'PENDING')
    .map((item) => ({ from: item.dates.from, to: item.dates.to }));

  const requesterName = me.data?.name ?? user?.name ?? 'You';
  const hasManager = Boolean(me.data?.managerId);
  const managerName = hasManager ? 'Your reporting manager' : null;

  const setType = (next: RequestType) => {
    setFormError(null);
    void navigate({ to: '/requests/new', search: { type: next }, replace: true });
  };

  const submit = (values: CreateRequestInput) => {
    setFormError(null);
    createRequest.mutate(values, {
      onSuccess: (request) => void navigate({ to: '/requests/$id', params: { id: request.id } }),
      onError: (error) =>
        setFormError(
          error instanceof ApiClientError ? error.message : 'Could not submit the request. Nothing was changed.',
        ),
    });
  };

  if (!me.isPending && !hasManager) {
    return (
      <>
        <PageHeader breadcrumb="My Requests / New request" title="New request" />
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState
            icon={<Users className="size-7" />}
            title="No reporting manager yet"
            description="Requests need a manager to route to. Ask an Admin to assign one — it usually takes a day."
          />
        </div>
        <div className="mt-4 text-center">
          <Button variant="secondary" asChild>
            <Link to="/requests">Back to my requests</Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumb="My Requests / New request"
        title="New request"
        description="Choose a type, fill in the details and review the approval path."
      />

      <div className="mb-4 max-w-md">
        <Segmented label="Request type" options={TYPE_OPTIONS} value={type} onChange={setType} />
      </div>

      {formError ? (
        <p role="alert" className="mb-3 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected">
          <b className="font-semibold">Could not submit.</b> {formError}
        </p>
      ) : null}

      {type === 'EXPENSE' ? (
        <ExpenseForm
          managerName={managerName}
          requesterName={requesterName}
          submitting={createRequest.isPending}
          onSubmit={submit}
          onCancel={() => void navigate({ to: '/requests' })}
        />
      ) : (
        <DateRangeForm
          key={type}
          mode={type}
          managerName={managerName}
          requesterName={requesterName}
          balance={balance.data}
          overlaps={overlaps}
          submitting={createRequest.isPending}
          onSubmit={submit}
          onCancel={() => void navigate({ to: '/requests' })}
        />
      )}

      <p className="mt-4 flex items-center gap-1.5 text-small text-faint">
        <Send className="size-3.5" aria-hidden="true" />
        Submitting sends the request to step 1 straight away.
      </p>
    </>
  );
}
