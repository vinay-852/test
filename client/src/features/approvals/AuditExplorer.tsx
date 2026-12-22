import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { Search } from 'lucide-react';
import { useState } from 'react';
import type { AuditEventDto } from '@approveit/shared';
import { UserAvatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AuditTimeline } from './AuditTimeline';

interface AuditListResponse {
  items: AuditEventDto[];
  page: number;
  pageSize: number;
  total: number;
}

const EVENT_LABEL: Record<string, string> = {
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SENT_BACK: 'Sent back',
  RESUBMITTED: 'Resubmitted',
  ESCALATED: 'Escalated',
  DELEGATED: 'Delegated',
  WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled',
  SYSTEM: 'System',
};

const EVENT_TONE: Record<string, string> = {
  SUBMITTED: 'bg-leave-soft text-leave',
  APPROVED: 'bg-approved-soft text-approved',
  REJECTED: 'bg-rejected-soft text-rejected',
  SENT_BACK: 'bg-sent-soft text-sent',
  RESUBMITTED: 'bg-cancelled-soft text-cancelled',
  ESCALATED: 'bg-pending-soft text-pending',
  DELEGATED: 'bg-sent-soft text-sent',
  WITHDRAWN: 'bg-withdrawn-soft text-withdrawn',
  CANCELLED: 'bg-cancelled-soft text-cancelled',
  SYSTEM: 'bg-surface-200 text-muted',
};

const when = (iso: string) => {
  try {
    return format(parseISO(iso), 'd MMM · HH:mm');
  } catch {
    return iso;
  }
};

/** HR/Admin audit log: a paged table with the selected request's history beside it. */
export function AuditExplorer() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search) params.set('search', search);

  const list = useQuery({
    queryKey: ['audit', page, search],
    queryFn: () => apiFetch<AuditListResponse>(`/audit?${params.toString()}`),
  });

  const selectedId = selected ?? list.data?.items[0]?.requestId ?? null;

  const timeline = useQuery({
    queryKey: ['audit', 'timeline', selectedId],
    queryFn: () => apiFetch<{ requestId: string; items: AuditEventDto[] }>(`/audit/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative max-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint"
            />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search the log…"
              aria-label="Search the audit log"
              className="pl-8"
            />
          </div>
          <span className="ml-auto text-small text-faint">
            {total} {total === 1 ? 'event' : 'events'}
          </span>
        </div>

        <Card className="p-0">
          {list.isPending ? (
            <div className="p-5">
              <SkeletonList rows={6} label="Loading the audit log" />
            </div>
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} className="border-0" />
          ) : (list.data?.items.length ?? 0) === 0 ? (
            <EmptyState variant="no-results" description="No events match that search." className="border-0" />
          ) : (
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">Every action, in time order</caption>
              <thead>
                <tr className="border-b border-line text-left">
                  {['When', 'Actor', 'Action', 'Detail'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-3 py-2 text-label font-semibold tracking-wide text-faint uppercase"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((event) => (
                  <tr
                    key={event.id}
                    onClick={() => setSelected(event.requestId)}
                    className={cn(
                      'cursor-pointer border-b border-line-2 transition-colors hover:bg-surface-50',
                      event.requestId === selectedId && 'bg-primary-50/50',
                    )}
                  >
                    <td className="px-3 py-2 text-faint">{when(event.at)}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        {event.actor ? <UserAvatar name={event.actor.name} className="size-5" /> : null}
                        {event.actor?.name ?? 'System'}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-label font-semibold',
                          EVENT_TONE[event.type] ?? 'bg-surface-200 text-muted',
                        )}
                      >
                        {EVENT_LABEL[event.type] ?? event.type}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-ink-2">{event.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {pageCount > 1 ? (
          <nav aria-label="Audit pages" className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page === 1}
              className="rounded-md border border-line px-2.5 py-1 text-small font-semibold disabled:opacity-45"
            >
              Previous
            </button>
            <span className="text-small text-faint">
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              disabled={page === pageCount}
              className="rounded-md border border-line px-2.5 py-1 text-small font-semibold disabled:opacity-45"
            >
              Next
            </button>
          </nav>
        ) : null}
      </div>

      <Card>
        <h2 className="mb-3 text-title font-semibold text-ink">
          {selectedId ? `History · ${selectedId.slice(-6)}` : 'History'}
        </h2>
        {!selectedId ? (
          <p className="text-small text-faint">Select a row to see that request’s full history.</p>
        ) : timeline.isPending ? (
          <SkeletonList rows={3} label="Loading history" />
        ) : timeline.isError ? (
          <ErrorState error={timeline.error} onRetry={() => void timeline.refetch()} className="border-0" />
        ) : (
          <AuditTimeline events={timeline.data?.items ?? []} />
        )}
      </Card>
    </div>
  );
}
