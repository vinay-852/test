import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { useMemo } from 'react';
import {
  REQUEST_STATUSES,
  REQUEST_TYPES,
  REQUEST_TYPE_LABEL,
  type AllRequestsQuery,
  type RequestDto,
  type RequestStatus,
  type RequestType,
} from '@approveit/shared';
import { SlaRing } from '@/components/molecules/SlaRing';
import { StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { Input } from '@/components/ui/input';
import { SkeletonList } from '@/components/ui/skeleton';
import { dayWord, formatDayRange, formatMoney, formatRelative } from '@/lib/format';
import { useAllRequests } from './hooks';

const STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SENT_BACK: 'Sent back',
  WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled',
  ESCALATED: 'Escalated',
};

const datesOf = (request: RequestDto) =>
  request.type === 'EXPENSE'
    ? formatDayRange(request.dates.from, request.dates.from)
    : formatDayRange(request.dates.from, request.dates.to);

const measureOf = (request: RequestDto) =>
  request.type === 'EXPENSE' ? formatMoney(request.amount ?? 0) : dayWord(request.dates.workingDays);

export interface AllRequestsProps {
  query: Partial<AllRequestsQuery>;
  onQueryChange: (patch: Partial<AllRequestsQuery>) => void;
  onClear: () => void;
  onOpen: (id: string) => void;
}

/**
 * FR-24: every request across the organisation for HR and Admin. Filters
 * combine freely and show as removable chips; a row opens the same detail page.
 */
export function AllRequests({ query, onQueryChange, onClear, onOpen }: AllRequestsProps) {
  const list = useAllRequests(query);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;

  const activeFilters = useMemo(() => {
    const chips: { key: keyof AllRequestsQuery; label: string }[] = [];
    if (query.type) chips.push({ key: 'type', label: `Type: ${REQUEST_TYPE_LABEL[query.type]}` });
    if (query.status) chips.push({ key: 'status', label: `Status: ${STATUS_LABEL[query.status]}` });
    if (query.from || query.to) {
      chips.push({ key: 'from', label: `Raised: ${query.from ?? 'any'} – ${query.to ?? 'any'}` });
    }
    if (query.search) chips.push({ key: 'search', label: `Search: ${query.search}` });
    if (query.requesterId) chips.push({ key: 'requesterId', label: 'One requester' });
    return chips;
  }, [query]);

  const columns = useMemo<ColumnDef<RequestDto, unknown>[]>(
    () => [
      {
        id: 'id',
        header: 'ID',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-small text-faint">#{row.original.id.slice(-4)}</span>
        ),
      },
      {
        id: 'requester',
        header: 'Requested by',
        enableSorting: false,
        cell: ({ row }) => <span className="font-semibold text-ink">{row.original.requester.name}</span>,
      },
      {
        id: 'type',
        header: 'Type',
        enableSorting: false,
        cell: ({ row }) => <TypeBadge type={row.original.type} />,
      },
      {
        id: 'dates',
        header: 'Dates',
        enableSorting: false,
        cell: ({ row }) => (
          <div>
            <span className="font-semibold text-ink">{datesOf(row.original)}</span>
            <span className="block text-small text-faint">{measureOf(row.original)}</span>
          </div>
        ),
      },
      {
        id: 'waiting',
        header: 'Waiting at',
        enableSorting: false,
        cell: ({ row }) => {
          const { currentStep, status } = row.original;
          if (status !== 'PENDING' && status !== 'ESCALATED') {
            return <span className="text-small text-faint">—</span>;
          }
          return (
            <span className="text-body text-ink-2">
              {currentStep.approver?.name ?? 'Unassigned'}
              {currentStep.approver ? ` · ${currentStep.approver.role}` : ''}
            </span>
          );
        },
      },
      {
        id: 'timeLeft',
        header: 'Time left',
        enableSorting: false,
        cell: ({ row }) => {
          const { currentStep, status } = row.original;
          if ((status !== 'PENDING' && status !== 'ESCALATED') || !currentStep.dueAt) {
            return <span className="text-small text-faint">—</span>;
          }
          return <SlaRing dueAt={currentStep.dueAt} timeoutHours={currentStep.timeoutHours} size={30} />;
        },
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'updated',
        header: 'Updated',
        enableSorting: false,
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
          <Button variant="ghost" size="sm" className="min-h-9" onClick={() => onOpen(row.original.id)}>
            Open <ArrowRight aria-hidden="true" />
          </Button>
        ),
      },
    ],
    [onOpen],
  );

  const filtered = activeFilters.length > 0;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form role="search" className="w-full max-w-[220px]" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="all-requests-search" className="sr-only">
            Search by person or reason
          </label>
          <Input
            id="all-requests-search"
            type="search"
            placeholder="Search person or reason…"
            value={query.search ?? ''}
            onChange={(event) => onQueryChange({ search: event.target.value || undefined })}
          />
        </form>

        <label className="sr-only" htmlFor="all-requests-type">
          Filter by type
        </label>
        <select
          id="all-requests-type"
          value={query.type ?? ''}
          onChange={(event) =>
            onQueryChange({ type: (event.target.value || undefined) as RequestType | undefined })
          }
          className="h-10 rounded-full border border-line bg-surface px-3 text-small font-semibold text-ink-2"
        >
          <option value="">All types</option>
          {REQUEST_TYPES.map((type) => (
            <option key={type} value={type}>
              {REQUEST_TYPE_LABEL[type]}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="all-requests-status">
          Filter by status
        </label>
        <select
          id="all-requests-status"
          value={query.status ?? ''}
          onChange={(event) =>
            onQueryChange({ status: (event.target.value || undefined) as RequestStatus | undefined })
          }
          className="h-10 rounded-full border border-line bg-surface px-3 text-small font-semibold text-ink-2"
        >
          <option value="">Any status</option>
          {REQUEST_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="all-requests-from">
          Raised from
        </label>
        <input
          id="all-requests-from"
          type="date"
          value={query.from ?? ''}
          onChange={(event) => onQueryChange({ from: event.target.value || undefined })}
          className="h-10 rounded-md border border-line bg-surface px-3 text-small text-ink-2"
        />
        <label className="sr-only" htmlFor="all-requests-to">
          Raised to
        </label>
        <input
          id="all-requests-to"
          type="date"
          value={query.to ?? ''}
          onChange={(event) => onQueryChange({ to: event.target.value || undefined })}
          className="h-10 rounded-md border border-line bg-surface px-3 text-small text-ink-2"
        />

        {filtered ? (
          <Button variant="ghost" size="sm" className="min-h-9" onClick={onClear}>
            <X aria-hidden="true" />
            Clear filters
          </Button>
        ) : null}

        <span className="ml-auto text-small text-faint" aria-live="polite">
          {list.isPending ? 'Loading…' : `${total} result${total === 1 ? '' : 's'}`}
        </span>
      </div>

      {filtered ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {activeFilters.map((chip) => (
            <button
              key={`${chip.key}-${chip.label}`}
              type="button"
              onClick={() =>
                onQueryChange(
                  chip.key === 'from' ? { from: undefined, to: undefined } : { [chip.key]: undefined },
                )
              }
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-primary-50 px-2.5 text-small font-semibold text-primary-600 hover:bg-surface-100"
            >
              {chip.label}
              <X aria-hidden="true" className="size-3" />
              <span className="sr-only">Remove filter</span>
            </button>
          ))}
        </div>
      ) : null}

      <Card className="p-3 sm:p-4">
        {list.isPending ? (
          <SkeletonList rows={5} label="Loading requests" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <DataTable
            data={items}
            columns={columns}
            label="All requests"
            getRowId={(row) => row.id}
            sorting={[]}
            onSortingChange={() => undefined}
            onRowClick={(row) => onOpen(row.id)}
            empty={
              <EmptyState
                variant={filtered ? 'no-results' : 'no-data'}
                title={filtered ? undefined : 'No requests yet'}
                description={
                  filtered
                    ? 'Try removing a filter or searching for something else.'
                    : 'Requests raised by anybody in the organisation appear here.'
                }
                {...(filtered ? { action: { label: 'Clear filters', onClick: onClear } } : {})}
              />
            }
          />
        )}

        {list.isFetching && !list.isPending ? (
          <p className="mt-2 flex items-center gap-1 text-small text-faint" role="status">
            <RotateCcw className="size-3 animate-spin" aria-hidden="true" /> Refreshing…
          </p>
        ) : null}
      </Card>
    </>
  );
}
