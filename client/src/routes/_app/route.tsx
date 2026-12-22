import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { SkeletonList } from '@/components/ui/skeleton';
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
  pendingComponent: () => (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <SkeletonList rows={6} label="Loading this page" />
    </main>
  ),
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
