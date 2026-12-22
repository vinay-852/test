import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick?: () => void };
  tone?: 'neutral' | 'danger';
  className?: string;
}

export function EmptyState({ icon, title, description, action, tone = 'neutral', className }: EmptyStateProps) {
  return (
    <div className={cn('grid place-items-center px-4 py-10 text-center', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'grid size-[70px] place-items-center rounded-full',
          tone === 'danger' ? 'bg-rejected-soft text-rejected' : 'bg-primary-50 text-primary-500',
        )}
      >
        {icon}
      </span>
      <p className="mt-3 text-title font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-small text-faint">{description}</p> : null}
      {action ? (
        <Button variant="primary" size="md" className="mt-3 min-h-11" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
