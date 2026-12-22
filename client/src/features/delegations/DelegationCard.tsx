import { CircleSlash, Trash2 } from 'lucide-react';
import type { DelegationDto, DelegationStatus } from '@approveit/shared';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge, RoleBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/async-state';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { delegationWhen, delegationWindow } from './format';

const STATUS_TONE: Record<DelegationStatus, 'approved' | 'pending' | 'withdrawn'> = {
  ACTIVE: 'approved',
  SCHEDULED: 'pending',
  ENDED: 'withdrawn',
};

const STATUS_LABEL: Record<DelegationStatus, string> = {
  ACTIVE: 'Active',
  SCHEDULED: 'Scheduled',
  ENDED: 'Ended',
};

/** The "3 requests approved on your behalf" line, or "Not used yet". */
export function usageLine(delegation: DelegationDto): string {
  if (delegation.usedCount === 0) {
    return delegation.status === 'SCHEDULED' ? 'Not used yet' : 'No decisions on your behalf';
  }
  const noun = delegation.usedCount === 1 ? 'request' : 'requests';
  return `${delegation.usedCount} ${noun} approved on your behalf`;
}

export interface DelegationCardProps {
  delegation: DelegationDto;
  onEnd?: (delegation: DelegationDto) => void;
  ending?: boolean;
}

/**
 * One delegation, from the list page: who is acting for you, the window, how
 * long is left, and how much of your queue they have already decided.
 */
export function DelegationCard({ delegation, onEnd, ending = false }: DelegationCardProps) {
  const { toUser, status } = delegation;
  const isPast = status === 'ENDED';

  return (
    <article
      className="flex flex-wrap items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3"
      aria-label={`${toUser.name}, ${STATUS_LABEL[status]}`}
    >
      <UserAvatar name={toUser.name} className="size-9" />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <b className="text-body font-semibold text-ink">{toUser.name}</b>
          <RoleBadge role={toUser.role} />
          <Badge tone={STATUS_TONE[status]} dot>
            {STATUS_LABEL[status]}
          </Badge>
        </div>
        <p className="mt-0.5 text-small text-faint">
          {delegationWindow(delegation.from, delegation.to)} · {delegationWhen(delegation)}
          <br />
          {usageLine(delegation)}
        </p>
      </div>

      {onEnd && !isPast ? (
        <Tooltip label="End this delegation now">
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            loading={ending}
            onClick={() => onEnd(delegation)}
            aria-label={`End delegation to ${toUser.name}`}
          >
            <Trash2 aria-hidden="true" />
            End
          </Button>
        </Tooltip>
      ) : null}
    </article>
  );
}

/** The empty state per tab, using the shared state kit. */
export function DelegationEmptyState({
  tab,
  onNew,
}: {
  tab: 'current' | 'past';
  onNew?: () => void;
}) {
  const current = tab === 'current';
  return (
    <EmptyState
      title={current ? 'No delegations yet' : 'No past delegations'}
      description={
        current
          ? 'Hand your approvals to a Manager or HR colleague while you are away.'
          : 'Windows that have ended stay here for the record.'
      }
      action={current && onNew ? { label: 'New delegation', onClick: onNew } : undefined}
      className="border-0"
    />
  );
}

/** A single line for the mobile list form of the timeline. */
export function DelegationListItem({ delegation }: { delegation: DelegationDto }) {
  return (
    <li className="flex items-center gap-2.5 border-b border-line-2 py-2.5 last:border-b-0">
      <UserAvatar name={delegation.toUser.name} className="size-7" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-small font-semibold text-ink">{delegation.toUser.name}</div>
        <div className="text-label text-faint">
          {delegationWindow(delegation.from, delegation.to)}
        </div>
      </div>
      <Badge tone={STATUS_TONE[delegation.status]} dot className="ml-auto">
        {STATUS_LABEL[delegation.status]}
      </Badge>
    </li>
  );
}

/** Shown under the list so the "on behalf of" rule is never a surprise. */
export function DelegationFootnote() {
  return (
    <p className="flex items-start gap-2 rounded-md bg-surface-100 px-3 py-2 text-small text-muted">
      <CircleSlash className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden="true" />
      When a delegation ends, the delegate immediately stops seeing your items. Anything decided during
      the window stays on the record as “on behalf of”.
    </p>
  );
}
