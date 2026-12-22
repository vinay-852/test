import { Slot, Slottable } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors duration-150 ease-standard disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        primary:
          'border-primary-500 bg-primary-500 text-white hover:border-primary-600 hover:bg-primary-600 dark:text-[#0f1013] dark:hover:bg-primary-600',
        secondary: 'border-line bg-surface text-ink-2 hover:bg-surface-100',
        ghost: 'border-transparent bg-transparent text-muted hover:bg-surface-100 hover:text-ink',
        danger: 'border-rejected/30 bg-rejected-soft text-rejected hover:bg-rejected/15',
        success: 'border-approved/30 bg-approved-soft text-approved hover:bg-approved/15',
        link: 'border-transparent bg-transparent px-0 text-primary-600 hover:underline',
      },
      size: {
        sm: 'h-8 px-2.5 text-small',
        md: 'h-9 px-3.5 text-body',
        lg: 'h-10 px-4 text-body',
        icon: 'size-8 p-0',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'md', block: false },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({
  className,
  variant,
  size,
  block,
  asChild,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, block }), className)}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {/* `asChild` merges onto a single child, so the spinner must not sit beside it. */}
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      <Slottable>{children}</Slottable>
    </Comp>
  );
}
