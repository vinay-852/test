import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'h-10 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-body text-ink shadow-e1 transition-shadow',
        'placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none',
        'aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-rejected/15',
        'disabled:bg-surface-100 disabled:text-faint',
        className,
      )}
      {...props}
    />
  );
}
