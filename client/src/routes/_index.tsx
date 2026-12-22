import { createFileRoute, redirect } from '@tanstack/react-router';
import { tokenStore } from '@/lib/tokenStore';

export const Route = createFileRoute('/_index')({
  beforeLoad: () => {
    throw redirect({ to: tokenStore.get() ? '/dashboard' : '/login' });
  },
});
