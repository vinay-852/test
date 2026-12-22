import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '@/components/molecules/PageHeader';
import { ManagerRequests } from '@/features/admin/ManagerRequests';

export const Route = createFileRoute('/_app/admin/manager-requests/')({
  head: () => ({ meta: [{ title: 'Manager requests · Approvelt' }] }),
  component: ManagerRequestsPage,
});

function ManagerRequestsPage() {
  return (
    <>
      <PageHeader
        title="Manager requests"
        description="Employees asking to be assigned a different reporting manager"
      />
      <ManagerRequests />
    </>
  );
}
