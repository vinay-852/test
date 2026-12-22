import { Link, useNavigate } from '@tanstack/react-router';
import { CalendarDays, CheckCircle2, Clock3, Inbox, Plane, Plus, Timer, TrendingUp } from 'lucide-react';
import type { RequestDto } from '@approveit/shared';
import { StatCard } from '@/components/molecules/StatCard';
import { SlaRing } from '@/components/molecules/SlaRing';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { Badge, StatusBadge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonList } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthStore } from '@/stores/auth';
import { dayWord, formatDayRange, formatMoney } from '@/lib/format';
import { useDashboardData } from './api';

const firstName = (name: string) => name.split(' ')[0] ?? name;

const summary = (request: RequestDto) =>
  request.type === 'EXPENSE'
    ? `${formatMoney(request.amount ?? 0)} · ${request.reason}`
    : `${formatDayRange(request.dates.from, request.dates.to)} · ${dayWord(request.dates.workingDays)}`;

export function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const { mine, balance, inbox, all, isApprover, isOversight } = useDashboardData(user?.role ?? 'EMPLOYEE');

  if (!user) return null;
  const requests = mine.data?.items ?? [];
  const open = requests.filter((r) => r.status === 'PENDING' || r.status === 'SENT_BACK').length;
  const approved = requests.filter((r) => r.status === 'APPROVED').length;
  const nextLeave = requests.find((r) => r.type === 'LEAVE' && (r.status === 'PENDING' || r.status === 'APPROVED'));
  const days = balance.data?.available ?? 0;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-h1 font-extrabold tracking-tight text-ink">
            Good morning, {firstName(user.name)}
          </h1>
          <p className="mt-0.5 text-body text-muted">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            {isOversight ? ' · organisation-wide totals' : ' · your requests and what needs your attention'}
          </p>
        </div>
        {user.role !== 'ADMIN' ? (
          <Button variant="primary" asChild>
            <Link to="/requests/new">
              <Plus aria-hidden="true" />
              New request
            </Link>
          </Button>
        ) : (
          <Button variant="primary" asChild>
            <Link to="/all-requests">
              <Inbox aria-hidden="true" />
              All requests
            </Link>
          </Button>
        )}
      </div>

      {isApprover ? (
        <section aria-labelledby="waiting-heading" className="grid gap-3">
          <div className="flex items-center justify-between">
            <h2 id="waiting-heading" className="text-title font-semibold text-ink">
              Waiting for you
            </h2>
            <Link to="/inbox" className="text-small font-semibold text-primary-600 hover:underline">
              Open inbox
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Waiting"
              value={inbox.data?.counts.waiting ?? 0}
              hint={`${inbox.data?.counts.over24h ?? 0} over 24 h`}
              icon={Inbox}
              tone="pending"
            />
            <StatCard label="Delegated to you" value={inbox.data?.counts.delegated ?? 0} icon={Clock3} tone="primary" />
            <StatCard label="Decided" value={inbox.data?.counts.decided ?? 0} icon={CheckCircle2} tone="approved" />
            {isOversight ? (
              <StatCard label="All requests" value={all.data?.total ?? 0} icon={TrendingUp} tone="neutral" />
            ) : (
              <StatCard label="Open requests" value={open} hint="Yours" icon={CalendarDays} tone="neutral" />
            )}
          </div>

          <Card className="p-0">
            {inbox.isPending ? (
              <div className="p-4">
                <SkeletonList rows={3} label="Loading your inbox" />
              </div>
            ) : inbox.isError ? (
              <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} className="border-0" />
            ) : (inbox.data?.items.length ?? 0) === 0 ? (
              <EmptyState variant="nothing-waiting" className="border-0" />
            ) : (
              <ul className="divide-y divide-line-2">
                {inbox.data?.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      to="/inbox/$id"
                      params={{ id: item.id }}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-50"
                    >
                      <SlaRing dueAt={item.currentStep.dueAt} timeoutHours={item.currentStep.timeoutHours} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-body font-semibold text-ink">{item.requester.name}</span>
                          <TypeBadge type={item.type} />
                        </div>
                        <p className="truncate text-small text-faint">{summary(item)}</p>
                      </div>
                      <span className="text-small font-semibold text-primary-600">Review</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      ) : null}

      {user.role !== 'ADMIN' ? (
        <>
          <section aria-labelledby="stats-heading" className="grid gap-3">
            <h2 id="stats-heading" className="text-title font-semibold text-ink">
              Your requests
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Open requests" value={open} hint="None sent back" icon={Inbox} tone="primary" />
              <StatCard label="Leave available" value={`${days} days`} hint={balance.data ? `${balance.data.used} used · ${balance.data.pending} pending` : undefined} icon={Plane} tone="pending" />
              <StatCard label="Approved" value={approved} hint="Most recent first" icon={CheckCircle2} tone="approved" />
              <StatCard
                label="Next leave"
                value={nextLeave ? formatDayRange(nextLeave.dates.from, nextLeave.dates.to) : '—'}
                hint={nextLeave ? `${dayWord(nextLeave.dates.workingDays)} · ${nextLeave.status === 'APPROVED' ? 'Approved' : 'Pending'}` : 'Nothing booked'}
                icon={Timer}
                tone="neutral"
              />
            </div>
          </section>

          <section aria-labelledby="recent-heading" className="grid gap-3">
            <div className="flex items-center justify-between">
              <h2 id="recent-heading" className="text-title font-semibold text-ink">
                My recent requests
              </h2>
              <Link to="/requests" className="text-small font-semibold text-primary-600 hover:underline">
                View all
              </Link>
            </div>
            <Card className="p-0">
              {mine.isPending ? (
                <div className="p-4">
                  <SkeletonList rows={4} label="Loading your requests" />
                </div>
              ) : mine.isError ? (
                <ErrorState error={mine.error} onRetry={() => void mine.refetch()} className="border-0" />
              ) : requests.length === 0 ? (
                <EmptyState
                  className="border-0"
                  title="No requests yet"
                  description="Raise a leave, WFH or expense request to get started."
                  action={{ label: '+ New request', onClick: () => void navigate({ to: '/requests/new' }) }}
                />
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Type</TableHead>
                          <TableHead>Dates</TableHead>
                          <TableHead>Current step</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {requests.map((request) => (
                          <TableRow key={request.id}>
                            <TableCell>
                              <TypeBadge type={request.type} />
                            </TableCell>
                            <TableCell>{formatDayRange(request.dates.from, request.dates.to)}</TableCell>
                            <TableCell className="text-muted">
                              {request.status === 'PENDING'
                                ? `${request.currentStep.approver?.name ?? 'Approver'} · step ${request.currentStep.index} of ${request.currentStep.total}`
                                : '—'}
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={request.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y divide-line-2 md:hidden">
                    {requests.map((request) => (
                      <li key={request.id} className="flex items-center gap-2 px-3 py-2.5">
                        <TypeBadge type={request.type} />
                        <span className="truncate text-small text-ink-2">{summary(request)}</span>
                        <span className="ml-auto">
                          <StatusBadge status={request.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          </section>
        </>
      ) : null}

      {isOversight ? (
        <section aria-labelledby="oversight-heading" className="grid gap-3">
          <h2 id="oversight-heading" className="text-title font-semibold text-ink">
            Organisation
          </h2>
          <Card className="flex flex-wrap items-center gap-4">
            <Badge tone="primary">HR &amp; Admin</Badge>
            <span className="text-body text-muted">
              {all.data?.total ?? 0} requests in total · open the all-requests view to filter by type, status or person.
            </span>
            <Button variant="secondary" size="sm" asChild className="ml-auto">
              <Link to="/all-requests">All requests</Link>
            </Button>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
