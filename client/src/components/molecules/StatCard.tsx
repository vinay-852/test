import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'neutral' | 'pending' | 'approved' | 'rejected' | 'primary';
  className?: string;
}

const TONE: Record<NonNullable<StatCardProps['tone']>, string> = {
  neutral: 'bg-surface-200 text-ink-2',
  primary: 'bg-primary-50 text-primary-600',
  pending: 'bg-pending-soft text-pending',
  approved: 'bg-approved-soft text-approved',
  rejected: 'bg-rejected-soft text-rejected',
};

export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral', className }: StatCardProps) {
  return (
    <Card className={cn('flex items-center gap-3', className)}>
      {Icon ? (
        <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-lg', TONE[tone])}>
          <Icon className="size-5" />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-label font-semibold tracking-[0.08em] text-faint uppercase">{label}</p>
        <p className="text-h2 font-extrabold tabular-nums text-ink">{value}</p>
        {hint ? <p className="truncate text-small text-faint">{hint}</p> : null}
      </div>
    </Card>
  );
}
