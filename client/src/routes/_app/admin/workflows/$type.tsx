import { createFileRoute, Link } from '@tanstack/react-router';
import { z } from 'zod';
import { REQUEST_TYPES, type RequestType } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { WorkflowBuilder } from '@/features/admin/WorkflowBuilder';
import { useWorkflow } from '@/features/admin/hooks';

const typeSchema = z.object({ type: z.enum(REQUEST_TYPES) });

export const Route = createFileRoute('/_app/admin/workflows/$type')({
  params: {
    parse: (params) => typeSchema.parse(params),
    stringify: (params) => ({ type: params.type }),
  },
  head: () => ({ meta: [{ title: 'Workflow · Approvelt' }] }),
  component: WorkflowBuilderPage,
});

function WorkflowBuilderPage() {
  const { type } = Route.useParams();
  const workflow = useWorkflow(type as RequestType);

  if (workflow.isPending) {
    return (
      <>
        <PageHeader breadcrumb="Workflows" title="Loading workflow…" />
        <SkeletonList rows={3} label="Loading the workflow" />
      </>
    );
  }

  if (workflow.isError || !workflow.data) {
    return (
      <>
        <PageHeader breadcrumb="Workflows" title="Workflow" />
        <ErrorState error={workflow.error} onRetry={() => void workflow.refetch()} />
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/workflows">Back to workflows</Link>
          </Button>
        </div>
      </>
    );
  }

  return <WorkflowBuilder type={type as RequestType} workflow={workflow.data} />;
}
