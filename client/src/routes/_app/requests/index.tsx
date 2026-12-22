import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Card } from '@/components/ui/card';

export const Route = createFileRoute('/_app/requests/')({
  head: () => ({ meta: [{ title: 'My Requests · Approvelt' }] }),
  component: () => (
    <>
      <PageHeader title="My Requests" description="Everything you have raised, newest first." />
      <Card>
        <p className="text-body text-muted">Requests arrive in the next milestone.</p>
      </Card>
    </>
  ),
});
