import { createFileRoute, redirect } from '@tanstack/react-router';
import { PageHeader } from '@/components/molecules/PageHeader';
import { AuditExplorer } from '@/features/approvals/AuditExplorer';
import { useAuthStore } from '@/stores/auth';

export const Route = createFileRoute('/_app/audit/')({
  head: () => ({ meta: [{ title: 'Audit · Approvelt' }] }),
  beforeLoad: () => {
    const role = useAuthStore.getState().user?.role;
    if (role !== 'HR' && role !== 'ADMIN') throw redirect({ to: '/dashboard' });
  },
  component: AuditPage,
});

function AuditPage() {
  return (
    <>
      <PageHeader title="Audit explorer" description="Every action, in time order." />
      <AuditExplorer />
    </>
  );
}
