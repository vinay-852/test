import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface InputProps extends ComponentProps<'input'> {
  /** Decorative icon drawn inside the field (search, mail, rupee…). */
  icon?: ReactNode;
  /** Control rendered at the end of the field, e.g. show/hide password. */
  trailing?: ReactNode;
}

export function Input({ className, type = 'text', icon, trailing, ...props }: InputProps) {
  if (!icon && !trailing) {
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

  return (
    <div className="relative">
      {icon ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 grid -translate-y-1/2 place-items-center text-faint [&_svg]:size-4"
        >
          {icon}
        </span>
      ) : null}
      <input
        type={type}
        className={cn(
          'h-10 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-body text-ink shadow-e1 transition-shadow',
          'placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none',
          'aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-rejected/15',
          'disabled:bg-surface-100 disabled:text-faint',
          icon && 'pl-9',
          trailing && 'pr-10',
          className,
        )}
        {...props}
      />
      {trailing ? <span className="absolute top-1/2 right-1.5 -translate-y-1/2">{trailing}</span> : null}
    </div>
  );
}
