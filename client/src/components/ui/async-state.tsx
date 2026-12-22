import { CircleAlert, Inbox, SearchX, TriangleAlert, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiClientError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Card } from './card';
import { SkeletonList } from './skeleton';

/**
 * The one loading / error / empty pattern used by every screen.
 * Loading keeps the final layout, errors say what happened and offer a retry,
 * empty states offer the next step. Colour is never the only signal.
 */

export type StateVariant = 'no-data' | 'no-results' | 'nothing-waiting' | 'all-caught-up' | 'not-found';

const VARIANT: Record<StateVariant, { icon: typeof Inbox; title: string; description: string }> = {
  'no-data': { icon: Inbox, title: 'Nothing here yet', description: 'New items will appear here as they are raised.' },
  'no-results': { icon: SearchX, title: 'No matches', description: 'Try removing a filter or searching for something else.' },
  'nothing-waiting': { icon: Inbox, title: 'Nothing waiting on you', description: 'New requests will appear here.' },
  'all-caught-up': { icon: Inbox, title: 'You are all caught up', description: 'No new notifications.' },
  'not-found': { icon: SearchX, title: 'Request not found', description: 'It may have been removed, or the link is wrong.' },
};

interface EmptyStateProps {
  variant?: StateVariant;
  title?: string;
  description?: string;
  action?: { label: string; onClick?: () => void; to?: string };
  className?: string;
}

export function EmptyState({ variant = 'no-data', title, description, action, className }: EmptyStateProps) {
  const preset = VARIANT[variant];
  const Icon = preset.icon;
  return (
    <Card className={cn('grid place-items-center px-4 py-10 text-center', className)}>
      <span aria-hidden="true" className="grid size-[70px] place-items-center rounded-full bg-primary-50 text-primary-500">
        <Icon className="size-7" />
      </span>
      <p className="mt-3 text-title font-semibold text-ink">{title ?? preset.title}</p>
      <p className="mt-1 max-w-sm text-small text-faint">{description ?? preset.description}</p>
      {action ? (
        <Button variant="primary" className="mt-3 min-h-11" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </Card>
  );
}

interface ErrorStateProps {
  error?: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

const describe = (error: unknown): { title: string; message: string; offline: boolean } => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { title: 'You are offline', message: 'Check the connection. Changes will not be sent until it returns.', offline: true };
  }
  if (error instanceof ApiClientError) {
    if (error.status === 404) return { title: 'Request not found', message: error.message, offline: false };
    if (error.status === 403) return { title: 'You do not have access', message: error.message, offline: false };
    if (error.status >= 500) return { title: 'Something went wrong', message: 'The server could not complete the request. Nothing was changed.', offline: false };
    return { title: 'Could not load this', message: error.message, offline: false };
  }
  return { title: 'Could not load this', message: 'Check your connection and try again.', offline: false };
};

export function ErrorState({ error, title, onRetry, className }: ErrorStateProps) {
  const info = describe(error);
  const Icon = info.offline ? WifiOff : info.title === 'You do not have access' ? CircleAlert : TriangleAlert;
  return (
    <Card className={cn('grid place-items-center px-4 py-10 text-center', className)} role="alert">
      <span aria-hidden="true" className="grid size-[70px] place-items-center rounded-full bg-rejected-soft text-rejected">
        <Icon className="size-7" />
      </span>
      <p className="mt-3 text-title font-semibold text-ink">{title ?? info.title}</p>
      <p className="mt-1 max-w-sm text-small text-faint">{info.message}</p>
      {onRetry ? (
        <Button variant="primary" className="mt-3 min-h-11" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </Card>
  );
}

interface AsyncStateProps {
  isPending: boolean;
  isError?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  /** Skeleton shown while pending; rows mirror the final layout. */
  loading?: ReactNode;
  empty?: ReactNode;
  children: ReactNode;
}

export function AsyncState({
  isPending,
  isError,
  error,
  isEmpty,
  onRetry,
  loading,
  empty,
  children,
}: AsyncStateProps) {
  if (isPending) return <>{loading ?? <SkeletonList rows={5} label="Loading" />}</>;
  if (isError) return <ErrorState error={error} onRetry={onRetry} />;
  if (isEmpty) return <>{empty ?? <EmptyState />}</>;
  return <>{children}</>;
}
