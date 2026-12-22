import { Info, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReportingNodeDto } from '@approveit/shared';
import { RoleBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useReportingTree } from './hooks';

export interface ReportingTreePickerProps {
  /** The user being edited; their own row and everyone below them are disabled. */
  userId: string | null;
  value: string | null;
  onSelect: (managerId: string | null) => void;
  /** Rendered as a Cancel button beside the hint when the caller has one. */
  onCancel?: () => void;
  className?: string;
}

const reasonFor = (node: ReportingNodeDto): string | null => {
  if (node.isSelf) return 'This user';
  if (!node.canManage) return 'Not a Manager or HR';
  if (node.wouldLoop) return '⊘ Would loop';
  return null;
};

/**
 * The reporting-line tree picker (FR-09). Disabled rows say why — nothing is
 * hidden silently — and the server refuses the same cases with a 400.
 */
export function ReportingTreePicker({ userId, value, onSelect, onCancel, className }: ReportingTreePickerProps) {
  const [term, setTerm] = useState('');
  const tree = useReportingTree(userId);

  const items = useMemo(() => {
    const all = tree.data?.items ?? [];
    if (!term.trim()) return all;
    const needle = term.trim().toLowerCase();
    return all.filter((node) => node.name.toLowerCase().includes(needle));
  }, [tree.data, term]);

  const selectedName = (tree.data?.items ?? []).find((node) => node.id === value)?.name ?? null;

  return (
    <div className={cn('grid gap-3', className)}>
      <div>
        <label htmlFor="manager-search" className="sr-only">
          Search by name
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint"
          />
          <Input
            id="manager-search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search by name…"
            className="pl-8"
          />
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto rounded-lg border border-line">
        {tree.isPending ? (
          <SkeletonList rows={4} label="Loading the hierarchy" />
        ) : tree.isError ? (
          <ErrorState error={tree.error} onRetry={() => void tree.refetch()} className="border-0" />
        ) : items.length === 0 ? (
          <EmptyState variant="no-results" description="Nobody matches that search." className="border-0" />
        ) : (
          <ul aria-label="Reporting hierarchy" className="divide-y divide-line-2">
            <li>
              <button
                type="button"
                onClick={() => onSelect(null)}
                aria-pressed={value === null}
                className={cn(
                  'flex min-h-10 w-full items-center gap-2 px-3 text-left text-body hover:bg-surface-100',
                  value === null && 'bg-primary-50',
                )}
              >
                <span className="font-semibold text-ink">No reporting manager</span>
                {value === null ? <span className="ml-auto text-small font-semibold text-primary-600">Selected</span> : null}
              </button>
            </li>
            {items.map((node) => {
              const blocked = node.isSelf || node.wouldLoop || !node.canManage;
              const reason = reasonFor(node);
              return (
                <li key={node.id}>
                  <button
                    type="button"
                    disabled={blocked}
                    aria-pressed={value === node.id}
                    aria-describedby={reason ? `reason-${node.id}` : undefined}
                    onClick={() => onSelect(node.id)}
                    style={{ paddingLeft: `${12 + Math.min(node.depth, 6) * 16}px` }}
                    className={cn(
                      'flex min-h-10 w-full items-center gap-2 pr-3 text-left text-body hover:bg-surface-100',
                      value === node.id && 'bg-primary-50',
                      blocked && 'cursor-not-allowed opacity-50 hover:bg-transparent',
                    )}
                  >
                    {node.depth > 0 ? (
                      <span aria-hidden="true" className="text-small text-faint">
                        ↳
                      </span>
                    ) : null}
                    <span className="font-semibold text-ink">{node.name}</span>
                    <RoleBadge role={node.role} />
                    {value === node.id ? (
                      <span className="ml-auto text-small font-semibold text-primary-600">Selected</span>
                    ) : reason ? (
                      <span id={`reason-${node.id}`} className="ml-auto text-small text-faint">
                        {reason}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="flex items-start gap-1.5 text-small text-faint">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {selectedName
          ? `${selectedName} will be the reporting manager.`
          : 'Nobody is selected yet. People below this user are disabled because choosing them would create a loop.'}
      </p>

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
