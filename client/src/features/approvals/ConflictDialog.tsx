import { TriangleAlert } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { RequestStatus } from '@approveit/shared';
import type { ConflictInfo } from './hooks';

interface ConflictDialogProps {
  conflict: ConflictInfo | null;
  /** Step label the approver was looking at, e.g. "Step 1 · Priya Nair". */
  previousStep: string;
  /** Step label after the refresh, e.g. "Step 2 · HR". */
  currentStep: string;
  onClose: () => void;
  onViewLatest: () => void;
}

export function ConflictDialog({
  conflict,
  previousStep,
  currentStep,
  onClose,
  onViewLatest,
}: ConflictDialogProps) {
  return (
    <Dialog open={conflict !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-full bg-pending-soft text-pending"
            >
              <TriangleAlert className="size-4" />
            </span>
            <div>
              <DialogTitle>This request was just updated</DialogTitle>
              <DialogDescription>
                {conflict?.actedBy
                  ? `${conflict.actedBy} acted on it first, so this action was not applied.`
                  : 'Someone else acted first, so this action was not applied.'}{' '}
                Nothing has been changed.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <dl className="grid gap-1.5 rounded-lg bg-surface-100 px-3 py-2.5 text-body">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-faint">Current step</dt>
            <dd className="flex items-center gap-1.5">
              <s className="text-faint">{previousStep}</s>
              <span aria-hidden="true" className="text-faint">
                →
              </span>
              <strong className="text-ink">{currentStep}</strong>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-faint">Status</dt>
            <dd>
              <StatusBadge status={(conflict?.status ?? 'PENDING') as RequestStatus} />
            </dd>
          </div>
        </dl>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={onViewLatest}>
            View latest
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
