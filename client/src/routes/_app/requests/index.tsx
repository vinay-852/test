import { zodValidator } from '@tanstack/zod-adapter';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, FileSearch, Inbox, Plus, RotateCcw, Search, SearchX, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import {
  REQUEST_STATUSES,
  REQUEST_TYPES,
  type RequestDto,
  type RequestStatus,
  type RequestType,
} from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { SlaRing } from '@/components/molecules/SlaRing';
import { Badge, StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CardList, DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useRequestList } from '@/features/requests/hooks';
import { ApiClientError } from '@/lib/api';
import { dayWord, formatDayRange, formatMoney, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

const requestSearchSchema = z.object({
  page: z.number().int().min(1).catch(1).default(1),
  pageSize: z.number().int().min(1).max(100).catch(10).default(10),
  status: z.enum(REQUEST_STATUSES).optional().catch(undefined),
  type: z.enum(REQUEST_TYPES).optional().catch(undefined),
  search: z.string().max(120).optional().catch(undefined),
  sortBy: z.enum(['updatedAt', 'raisedAt', 'status']).catch('raisedAt').default('raisedAt'),
  sortDir: z.enum(['asc', 'desc']).catch('desc').default('desc'),
});

type RequestSearch = z.infer<typeof requestSearchSchema>;

export const Route = createFileRoute('/_app/requests/')({
  validateSearch: zodValidator(requestSearchSchema),
  head: () => ({ meta: [{ title: 'My Requests · Approvelt' }] }),
  component: MyRequestsPage,
});

const STATUS_FILTERS: { value: RequestStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SENT_BACK', label: 'Sent back' },
];

const stepSummary = (request: RequestDto) => {
  if (request.status === 'PENDING' || request.status === 'ESCALATED') {
    const approver = request.currentStep.approver?.name ?? 'the approver';
    return {
      name: approver,
      detail: `Step ${request.currentStep.index} of ${request.currentStep.total}`,
      waiting: true,
    };
  }
  const last = [...request.steps].reverse().find((step) => step.actedAt);
  if (request.status === 'APPROVED') {
    return { name: `Approved by ${last?.approver?.name ?? 'the approver'}`, detail: '', waiting: false };
  }
  if (request.status === 'REJECTED') {
    return { name: `Rejected by ${last?.approver?.name ?? 'the approver'}`, detail: '', waiting: false };
  }
  if (request.status === 'SENT_BACK') return { name: 'Sent back to you', detail: 'Edit and resubmit', waiting: false };
  if (request.status === 'WITHDRAWN') return { name: 'Withdrawn by you', detail: '', waiting: false };
  return { name: 'Cancelled by you', detail: '', waiting: false };
};

const amountOrDays = (request: RequestDto) =>
  request.type === 'EXPENSE' ? formatMoney(request.amount ?? 0) : dayWord(request.dates.workingDays);

const dateLabel = (request: RequestDto) =>
  request.type === 'EXPENSE'
    ? formatDayRange(request.dates.from, request.dates.from)
    : formatDayRange(request.dates.from, request.dates.to);

function MyRequestsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [term, setTerm] = useState(search.search ?? '');

  const query = useMemo(
    () => ({
      page: search.page,
      pageSize: search.pageSize,
      ...(search.status ? { status: search.status } : {}),
      ...(search.type ? { type: search.type } : {}),
      ...(search.search ? { search: search.search } : {}),
      sortBy: search.sortBy,
      sortDir: search.sortDir,
    }),
    [search],
  );

  const list = useRequestList(query);

  const update = (patch: Partial<RequestSearch>) =>
    void navigate({ search: (previous: RequestSearch) => ({ ...previous, page: 1, ...patch }) });

  const clearFilters = () => {
    setTerm('');
    void navigate({ search: { page: 1, pageSize: search.pageSize, sortBy: search.sortBy, sortDir: search.sortDir } });
  };

  const columns = useMemo<ColumnDef<RequestDto, unknown>[]>(
    () => [
      {
        id: 'type',
        header: 'Type',
        accessorFn: (row) => row.type,
        enableSorting: false,
        cell: ({ row }) => <TypeBadge type={row.original.type} />,
      },
      {
        id: 'dates',
        header: 'Dates',
        accessorFn: (row) => row.dates.from,
        enableSorting: false,
        cell: ({ row }) => (
          <div>
            <span className="font-semibold text-ink">{dateLabel(row.original)}</span>
            <span className="block text-small text-faint">{amountOrDays(row.original)}</span>
          </div>
        ),
      },
      {
        id: 'step',
        header: 'Current step',
        enableSorting: false,
        cell: ({ row }) => {
          const summary = stepSummary(row.original);
          const dueAt = row.original.currentStep.dueAt;
          return (
            <div className="flex items-center gap-2">
              {summary.waiting && dueAt ? (
                <SlaRing dueAt={dueAt} timeoutHours={row.original.currentStep.timeoutHours} size={30} />
              ) : null}
              <div className="min-w-0">
                <span className="block truncate font-semibold text-ink">{summary.name}</span>
                {summary.detail ? <span className="block text-small text-faint">{summary.detail}</span> : null}
              </div>
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'updatedAt',
        header: 'Updated',
        accessorKey: 'updatedAt',
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="text-small whitespace-nowrap text-faint">
            {formatRelative(row.original.updatedAt)}
          </time>
        ),
      },
      {
        id: 'open',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            to="/requests/$id"
            params={{ id: row.original.id }}
            className="inline-flex min-h-9 items-center gap-1 text-small font-semibold text-primary-600 hover:underline"
            aria-label={`Open request ${dateLabel(row.original)}`}
          >
            Open <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ),
      },
    ],
    [],
  );

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const first = total === 0 ? 0 : (search.page - 1) * search.pageSize + 1;
  const last = Math.min(search.page * search.pageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / search.pageSize));
  const filtered = Boolean(search.status ?? search.type ?? search.search);

  const emptyState = filtered ? (
    <EmptyState
      icon={<SearchX className="size-7" />}
      title="No matches"
      description="Try removing a filter or searching for something else."
      action={{ label: 'Clear filters', onClick: clearFilters }}
    />
  ) : (
    <EmptyState
      icon={<Inbox className="size-7" />}
      title="No requests yet"
      description="Raise a leave, WFH or expense request to get started."
      action={{ label: '+ New request', onClick: () => void navigate({ to: '/requests/new' }) }}
    />
  );

  const errorState = (
    <EmptyState
      icon={<FileSearch className="size-7" />}
      tone="danger"
      title="Could not load requests"
      description={
        list.error instanceof ApiClientError
          ? `The server said: ${list.error.message}. Nothing was changed.`
          : 'Check your connection and try again.'
      }
      action={{ label: '⟳ Try again', onClick: () => void list.refetch() }}
    />
  );

  return (
    <>
      <PageHeader
        title="My Requests"
        description="Everything you have raised, newest first."
        action={
          <Button variant="primary" size="md" className="min-h-11" asChild>
            <Link to="/requests/new">
              <Plus aria-hidden="true" /> New request
            </Link>
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form
          className="w-full max-w-[250px]"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            update({ search: term.trim() || undefined });
          }}
        >
          <label htmlFor="request-search" className="sr-only">
            Search requests
          </label>
          <div className="relative">
            <Input
              id="request-search"
              type="search"
              value={term}
              placeholder="Search requests…"
              className="pl-8"
              onChange={(event) => setTerm(event.target.value)}
              onBlur={() => update({ search: term.trim() || undefined })}
            />
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          </div>
        </form>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((filter) => {
            const active = (search.status ?? 'ALL') === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  update({ status: filter.value === 'ALL' ? undefined : (filter.value as RequestStatus) })
                }
                className={cn(
                  'inline-flex min-h-9 items-center rounded-full border px-3 text-small font-semibold transition-colors',
                  active
                    ? 'border-primary-500 bg-primary-50 text-primary-600'
                    : 'border-line bg-surface text-muted hover:bg-surface-100 hover:text-ink',
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <label className="sr-only" htmlFor="request-type">
          Filter by type
        </label>
        <select
          id="request-type"
          value={search.type ?? ''}
          onChange={(event) => update({ type: (event.target.value || undefined) as RequestType | undefined })}
          className="h-9 rounded-full border border-line bg-surface px-3 text-small font-semibold text-ink-2"
        >
          <option value="">All types</option>
          {REQUEST_TYPES.map((type) => (
            <option key={type} value={type}>
              {type === 'WFH' ? 'Work from home' : type === 'LEAVE' ? 'Leave' : 'Expense'}
            </option>
          ))}
        </select>

        {filtered ? (
          <button type="button" onClick={clearFilters} className="min-h-9 text-small font-semibold text-muted hover:text-ink">
            <X className="mr-0.5 inline size-3.5" aria-hidden="true" /> Clear
          </button>
        ) : null}

        <span className="ml-auto text-small text-faint" aria-live="polite">
          {list.isPending ? 'Loading…' : `${total} result${total === 1 ? '' : 's'}`}
        </span>
      </div>

      <Card className="p-3 sm:p-4">
        {list.isPending ? (
          <SkeletonList rows={5} label="Loading requests" />
        ) : list.isError ? (
          errorState
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                data={items}
                columns={columns}
                label="My requests"
                getRowId={(row) => row.id}
                sorting={[{ id: search.sortBy, desc: search.sortDir === 'desc' }]}
                onSortingChange={(next) => {
                  const firstSort = next[0];
                  update({
                    sortBy: (firstSort?.id ?? 'raisedAt') as RequestSearch['sortBy'],
                    sortDir: firstSort?.desc === false ? 'asc' : 'desc',
                  });
                }}
                onRowClick={(row) => void navigate({ to: '/requests/$id', params: { id: row.id } })}
                empty={emptyState}
              />
            </div>

            <CardList
              data={items}
              label="My requests"
              getKey={(row) => row.id}
              empty={emptyState}
              renderCard={(row) => {
                const summary = stepSummary(row);
                return (
                  <Link
                    to="/requests/$id"
                    params={{ id: row.id }}
                    className="block rounded-lg border border-line p-3 hover:bg-surface-50"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <TypeBadge type={row.type} />
                      <StatusBadge status={row.status} />
                    </div>
                    <p className="text-body font-semibold text-ink">
                      {dateLabel(row)} · {amountOrDays(row)}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-small text-faint">{summary.name}</span>
                      <span className="text-small font-semibold text-primary-600">Open ›</span>
                    </div>
                  </Link>
                );
              }}
            />

            {items.length > 0 ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-small text-faint">
                  Showing {first}–{last} of {total}
                </span>
                <nav aria-label="Pagination" className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-9"
                    disabled={search.page <= 1}
                    onClick={() => void navigate({ search: (previous: RequestSearch) => ({ ...previous, page: previous.page - 1 }) })}
                  >
                    ‹ Previous
                  </Button>
                  <span className="px-2 text-small font-semibold text-ink">
                    Page {search.page} of {pageCount}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-9"
                    disabled={search.page >= pageCount}
                    onClick={() => void navigate({ search: (previous: RequestSearch) => ({ ...previous, page: previous.page + 1 }) })}
                  >
                    Next ›
                  </Button>
                </nav>
              </div>
            ) : null}
          </>
        )}
      </Card>

      {list.isFetching && !list.isPending ? (
        <p className="mt-2 flex items-center gap-1 text-small text-faint" role="status">
          <RotateCcw className="size-3 animate-spin" aria-hidden="true" /> Refreshing…
        </p>
      ) : null}

      {filtered ? (
        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-small text-faint">
          Active filters
          {search.status ? (
            <Badge tone="primary">
              Status: {STATUS_FILTERS.find((f) => f.value === search.status)?.label ?? search.status}
            </Badge>
          ) : null}
          {search.type ? <Badge tone="primary">Type: {search.type}</Badge> : null}
          {search.search ? <Badge tone="primary">Search: {search.search}</Badge> : null}
        </p>
      ) : null}
    </>
  );
}
