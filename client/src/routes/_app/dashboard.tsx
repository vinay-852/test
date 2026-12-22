import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/features/dashboard/Dashboard';

export const Route = createFileRoute('/_app/dashboard')({
  head: () => ({ meta: [{ title: 'Dashboard · Approvelt' }] }),
  component: Dashboard,
});
