import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useAuthStore } from '@/stores/auth';

/**
 * Delegations are for people who approve: a Manager or HR user hands their
 * queue to someone else. Everyone else is sent to the dashboard, and the
 * server refuses the matching API calls with 403 too.
 */
export const Route = createFileRoute('/_app/delegations')({
  beforeLoad: () => {
    const role = useAuthStore.getState().user?.role;
    if (role !== 'MANAGER' && role !== 'HR') throw redirect({ to: '/dashboard' });
  },
  component: () => <Outlet />,
});
