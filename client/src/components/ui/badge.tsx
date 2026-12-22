import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import type { RequestStatus, Role, RequestType } from '@approveit/shared';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-small font-semibold whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-200 text-ink-2',
        primary: 'bg-primary-50 text-primary-600',
        pending: 'bg-pending-soft text-pending',
        approved: 'bg-approved-soft text-approved',
        rejected: 'bg-rejected-soft text-rejected',
        sent: 'bg-sent-soft text-sent',
        withdrawn: 'bg-withdrawn-soft text-withdrawn',
        cancelled: 'bg-cancelled-soft text-cancelled',
        escalated: 'bg-escalated-soft text-escalated',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { dot?: boolean };

export function Badge({ className, tone, dot = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-85" /> : null}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<RequestStatus, NonNullable<BadgeProps['tone']>> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SENT_BACK: 'sent',
  WITHDRAWN: 'withdrawn',
  CANCELLED: 'cancelled',
  ESCALATED: 'escalated',
};

const STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SENT_BACK: 'Sent Back',
  WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled',
  ESCALATED: 'Escalated',
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

const ROLE_STYLE: Record<Role, string> = {
  EMPLOYEE: 'bg-role-employee-soft text-role-employee',
  MANAGER: 'bg-role-manager-soft text-role-manager',
  HR: 'bg-role-hr-soft text-role-hr',
  ADMIN: 'bg-role-admin-soft text-role-admin',
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-small font-semibold', ROLE_STYLE[role], className)}>
      {role.charAt(0) + role.slice(1).toLowerCase()}
    </span>
  );
}

const TYPE_STYLE: Record<RequestType, string> = {
  LEAVE: 'bg-leave-soft text-leave',
  WFH: 'bg-wfh-soft text-wfh',
  EXPENSE: 'bg-expense-soft text-expense',
};

const TYPE_LABEL: Record<RequestType, string> = { LEAVE: 'Leave', WFH: 'WFH', EXPENSE: 'Expense' };

export function TypeBadge({ type }: { type: RequestType }) {
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-small font-semibold', TYPE_STYLE[type])}>
      {TYPE_LABEL[type]}
    </span>
  );
}
