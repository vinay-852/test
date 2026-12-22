import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useAuthStore } from '@/stores/auth';

/**
 * Inbox is only for people who approve: Managers and HR. Admin sees the audit
 * explorer instead. The server refuses the matching API calls with 403 too.
 */
export const Route = createFileRoute('/_app/inbox')({
  beforeLoad: () => {
    const role = useAuthStore.getState().user?.role;
    if (role !== 'MANAGER' && role !== 'HR') throw redirect({ to: '/dashboard' });
  },
  component: () => <Outlet />,
});
