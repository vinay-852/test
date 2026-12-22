import { Check, CornerUpLeft, History, X } from 'lucide-react';
import type { DecisionAction, RequestDto, RequestStatus, Role } from '@approveit/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type Viewer = 'REQUESTER' | 'APPROVER' | 'DELEGATE' | 'OVERSIGHT';

/**
 * Who is looking, derived from the request and the signed-in user, mirroring
 * the role-aware action bar matrix in the design system.
 */
export function viewerOf(request: RequestDto, user: { id: string; role: Role }): Viewer {
  if (request.requester.id === user.id) return 'REQUESTER';
  const current = request.currentStep;
  if (current.approver?.id === user.id) return 'APPROVER';
  if (user.role === 'HR' || user.role === 'ADMIN') return 'OVERSIGHT';
  return 'DELEGATE';
}

const canDecide = (status: RequestStatus, viewer: Viewer) =>
  status === 'PENDING' && (viewer === 'APPROVER' || viewer === 'DELEGATE');

interface ApproverActionBarProps {
  request: RequestDto;
  viewer: Viewer;
  /** True when the caller is acting through a delegation. */
  onBehalfOf?: { name: string } | null;
  className?: string;
  /** Mobile layout: full-width buttons, primary action last. */
  compact?: boolean;
  onDecision: (action: DecisionAction) => void;
  onViewHistory?: () => void;
}

export function ApproverActionBar({
  request,
  viewer,
  onBehalfOf,
  className,
  compact = false,
  onDecision,
  onViewHistory,
}: ApproverActionBarProps) {
  const actions = canDecide(request.status, viewer);

  if (!actions) {
    return (
      <div className={cn('flex items-center gap-2', className)}>
        {onViewHistory ? (
          <Button variant="ghost" onClick={onViewHistory}>
            <History aria-hidden="true" />
            View history
          </Button>
        ) : null}
        <span className="text-small text-faint">
          {request.status === 'PENDING' && viewer === 'REQUESTER'
            ? 'Waiting on the current approver'
            : 'No actions available'}
        </span>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', compact && 'w-full', className)}>
      <Button
        variant="secondary"
        className={compact ? 'flex-1' : undefined}
        onClick={() => onDecision('SEND_BACK')}
      >
        <CornerUpLeft aria-hidden="true" />
        Send back
      </Button>
      <Button
        variant="danger"
        className={compact ? 'flex-1' : undefined}
        onClick={() => onDecision('REJECT')}
      >
        <X aria-hidden="true" />
        Reject
      </Button>
      <Button
        variant="primary"
        className={compact ? 'flex-1' : undefined}
        onClick={() => onDecision('APPROVE')}
      >
        <Check aria-hidden="true" />
        Approve
      </Button>
      {onBehalfOf ? (
        <p className="w-full text-small text-faint">Recorded as on behalf of {onBehalfOf.name}</p>
      ) : null}
    </div>
  );
}
