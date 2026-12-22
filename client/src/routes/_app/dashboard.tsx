import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Card } from '@/components/ui/card';
import { useAuthStore } from '@/stores/auth';

export const Route = createFileRoute('/_app/dashboard')({
  head: () => ({ meta: [{ title: 'Dashboard · Approvelt' }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const firstName = user?.name.split(' ')[0] ?? 'there';

  return (
    <>
      <PageHeader title={`Good morning, ${firstName}`} description="Your requests and what needs your attention." />
      <Card>
        <p className="text-body text-muted">Dashboard cards arrive with the request milestone.</p>
      </Card>
    </>
  );
}
