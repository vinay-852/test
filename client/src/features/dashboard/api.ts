import { useQueries } from '@tanstack/react-query';
import { allRequestsQueryOptions } from '@/features/admin/api';
import { inboxQueryOptions } from '@/features/approvals/api';
import { leaveBalanceQueryOptions, requestListQueryOptions } from '@/features/requests/api';

/** Everything the dashboard needs, reusing the list queries so cache is shared. */
export function useDashboardData(role: string) {
  const isApprover = role === 'MANAGER' || role === 'HR';
  const isOversight = role === 'HR' || role === 'ADMIN';

  const [mine, balance, inbox, all] = useQueries({
    queries: [
      requestListQueryOptions({ page: 1, pageSize: 4, sortBy: 'raisedAt', sortDir: 'desc' }),
      leaveBalanceQueryOptions,
      isApprover ? inboxQueryOptions({ page: 1, pageSize: 4, tab: 'waiting', sort: 'longest' }) : idle('inbox'),
      isOversight ? allRequestsQueryOptions({ page: 1, pageSize: 1 }) : idle('all'),
    ],
  });

  return { mine, balance, inbox, all, isApprover, isOversight };
}

/** A disabled query keeps hook order stable without fetching. */
const idle = (key: string) => ({ queryKey: ['dashboard', key, 'idle'], queryFn: () => null, enabled: false });
