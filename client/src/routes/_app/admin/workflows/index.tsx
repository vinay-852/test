import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilLine, Workflow } from 'lucide-react';
import type { WorkflowDto } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Badge, TypeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { useWorkflows } from '@/features/admin/hooks';
import { ApiClientError } from '@/lib/api';

export const Route = createFileRoute('/_app/admin/workflows/')({
  head: () => ({ meta: [{ title: 'Workflows · Approvelt' }] }),
  component: WorkflowsPage,
});

/** "Reporting manager 48 h → HR 24 h if days > 3" — the chain preview on a card. */
function ChainPreview({ workflow }: { workflow: WorkflowDto }) {
  const steps = [...workflow.steps].sort((a, b) => a.index - b.index);
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-small">
      {steps.map((step, position) => (
        <span key={step.index} className="flex items-center gap-2">
          {position > 0 ? (
            <span aria-hidden="true" className="text-faint">
              →
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={
                step.role === 'HR'
                  ? 'grid size-5 place-items-center rounded-full bg-role-hr-soft text-[9px] text-role-hr'
                  : 'grid size-5 place-items-center rounded-full bg-primary-50 text-[9px] text-primary-600'
              }
            >
              {step.role === 'HR' ? '♥' : '👤'}
            </span>
            <span className="font-semibold text-ink-2">
              {step.role === 'HR' ? 'HR' : 'Reporting manager'}
            </span>
            <span className="text-faint">{step.timeoutHours} h</span>
            {step.condition ? (
              <span className="rounded-full bg-surface-200 px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                if {step.condition.field === 'DAYS' ? 'days' : 'amount'}{' '}
                {step.condition.operator === 'GT' ? '>' : step.condition.operator === 'GTE' ? '≥' : '<'}{' '}
                {step.condition.field === 'AMOUNT'
                  ? `₹${step.condition.value.toLocaleString('en-IN')}`
                  : step.condition.value}
              </span>
            ) : null}
          </span>
        </span>
      ))}
    </div>
  );
}

function WorkflowsPage() {
  const list = useWorkflows();

  return (
    <>
      <PageHeader
        title="Approval workflows"
        description="One workflow per request type. Changes apply to requests raised afterwards."
      />

      {list.isPending ? (
        <SkeletonList rows={3} label="Loading workflows" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (list.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          variant="no-data"
          title="No workflows yet"
          description="Each request type gets one workflow. They appear here once the server seeds them."
        />
      ) : (
        <div className="grid gap-3">
          {(list.data?.items ?? []).map((workflow) => (
            <Card key={workflow.type} className="p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center gap-2">
                <TypeBadge type={workflow.type} />
                <span className="text-body font-semibold text-ink">{workflow.name}</span>
                <Badge tone={workflow.active ? 'approved' : 'neutral'}>
                  {workflow.active ? 'Active' : 'Inactive'}
                </Badge>
                <span className="ml-auto text-small text-faint">
                  {workflow.updatedAt.startsWith('1970')
                    ? 'Default chain'
                    : `Edited ${new Date(workflow.updatedAt).toLocaleDateString()}`}{' '}
                  · {workflow.inProgress} in progress
                </span>
                <Button variant="secondary" size="sm" className="min-h-9" asChild>
                  <Link to="/admin/workflows/$type" params={{ type: workflow.type }}>
                    <PencilLine aria-hidden="true" />
                    Edit
                  </Link>
                </Button>
              </div>
              <ChainPreview workflow={workflow} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
