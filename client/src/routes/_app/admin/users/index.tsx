import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '@/components/molecules/PageHeader';
import { UsersTable } from '@/features/admin/UsersTable';

export const Route = createFileRoute('/_app/admin/users/')({
  head: () => ({ meta: [{ title: 'Users · Approvelt' }] }),
  component: UsersPage,
});

function UsersPage() {
  return (
    <>
      <PageHeader
        title="People"
        description="Roles, reporting managers and leave entitlement. A reporting line can never loop."
      />
      <UsersTable />
    </>
  );
}
