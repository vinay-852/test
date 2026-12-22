import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { FullPageSpinner } from '@/components/ui/spinner';
import { AppShell } from '@/components/templates/AppShell';
import { meQueryOptions } from '@/features/auth/api';
import { tokenStore } from '@/lib/tokenStore';
import { useAuthStore } from '@/stores/auth';

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    if (!tokenStore.get()) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    const user = await context.queryClient.ensureQueryData(meQueryOptions).catch(() => null);
    if (!user) {
      useAuthStore.getState().logout();
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    useAuthStore.getState().setUser(user);
    return { user };
  },
  pendingComponent: () => <FullPageSpinner label="Restoring your session" />,
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
