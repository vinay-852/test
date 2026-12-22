import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useAuthStore } from '@/stores/auth';

/**
 * Admin-only area: workflows, users and manager requests. Everyone else is
 * sent to the dashboard; the server refuses the matching API calls with 403.
 */
export const Route = createFileRoute('/_app/admin')({
  beforeLoad: () => {
    const role = useAuthStore.getState().user?.role;
    if (role !== 'ADMIN') throw redirect({ to: '/dashboard' });
  },
  component: () => <Outlet />,
});
