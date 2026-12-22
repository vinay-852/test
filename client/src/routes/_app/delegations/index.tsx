import { createFileRoute } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CreateDelegationInput, DelegationConflictDetails, DelegationDto } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CreateDelegationDialog, inlineErrorFor } from '@/features/delegations/CreateDelegationDialog';
import { DelegationCard, DelegationEmptyState, DelegationFootnote } from '@/features/delegations/DelegationCard';
import { DelegationWindowTimeline } from '@/features/delegations/DelegationWindowTimeline';
import {
  circularFrom,
  useCreateDelegation,
  useDelegationCandidates,
  useDelegations,
  useEndDelegation,
} from '@/features/delegations/hooks';

export const Route = createFileRoute('/_app/delegations/')({
  head: () => ({ meta: [{ title: 'Delegations · Approvelt' }] }),
  component: DelegationsPage,
});

type Tab = 'current' | 'past';

const TABS: { value: Tab; label: string }[] = [
  { value: 'current', label: 'Active & scheduled' },
  { value: 'past', label: 'Past' },
];

function DelegationsPage() {
  const [tab, setTab] = useState<Tab>('current');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [conflict, setConflict] = useState<DelegationConflictDetails | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const { data, isPending, isError, error, refetch } = useDelegations();
  const candidates = useDelegationCandidates();
  const create = useCreateDelegation();
  const end = useEndDelegation();

  const items = useMemo(() => data?.items ?? [], [data]);
  const current = items.filter((item) => item.status !== 'ENDED');
  const past = items.filter((item) => item.status === 'ENDED');

  const submit = (values: CreateDelegationInput) => {
    setConflict(null);
    setInlineError(null);
    create.mutate(values, {
      onSuccess: () => setDialogOpen(false),
      onError: (error) => {
        const circular = circularFrom(error);
        if (circular) {
          setConflict(circular);
          return;
        }
        // Any other server refusal is explained in place too, not only in a toast.
        const message = inlineErrorFor(error);
        if (message) setInlineError(message);
      },
    });
  };

  return (
    <TooltipProvider delayDuration={200}>
      <PageHeader
        title="Delegations"
        description="Hand over approvals while away. The delegate sees your pending items."
        action={
          <Button variant="primary" className="min-h-11" onClick={() => setDialogOpen(true)}>
            <Plus aria-hidden="true" />
            New delegation
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList aria-label="Delegation views">
          {TABS.map((entry) => {
            const count = entry.value === 'current' ? current.length : past.length;
            return (
              <TabsTrigger key={entry.value} value={entry.value}>
                {entry.label}
                {count > 0 ? (
                  <span className="ml-1.5 rounded-full bg-surface-200 px-1.5 text-label font-bold text-ink-2">
                    {count}
                  </span>
                ) : null}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {TABS.map((entry) => {
          const list = entry.value === 'current' ? current : past;
          return (
            <TabsContent key={entry.value} value={entry.value}>
              {isPending ? (
                <SkeletonList rows={2} label="Loading your delegations" />
              ) : isError ? (
                <ErrorState error={error} onRetry={refetch} />
              ) : list.length === 0 ? (
                <Card className="p-0">
                  <DelegationEmptyState tab={entry.value} onNew={() => setDialogOpen(true)} />
                </Card>
              ) : (
                <div className="grid gap-2.5">
                  {list.map((delegation: DelegationDto) => (
                    <DelegationCard
                      key={delegation.id}
                      delegation={delegation}
                      ending={end.isPending && end.variables === delegation.id}
                      onEnd={(target) => end.mutate(target.id)}
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <div className="mt-4 grid gap-4">
        <DelegationFootnote />
        <DelegationWindowTimeline delegations={current} />
      </div>

      <CreateDelegationDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setConflict(null);
            setInlineError(null);
          }
        }}
        candidates={candidates.data?.items ?? []}
        candidatesLoading={candidates.isPending}
        submitting={create.isPending}
        conflict={conflict}
        serverError={inlineError}
        onSubmit={submit}
        onDismissConflict={() => {
          setConflict(null);
          setInlineError(null);
        }}
      />
    </TooltipProvider>
  );
}
