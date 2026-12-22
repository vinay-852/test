import { cn } from '@/lib/utils';

export function Progress({
  value,
  max = 100,
  label,
  className,
}: {
  value: number;
  max?: number;
  label: string;
  className?: string;
}) {
  const percent = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-200', className)}
    >
      <div className="h-full rounded-full bg-primary-500 transition-[width] duration-500 ease-standard" style={{ width: `${percent}%` }} />
    </div>
  );
}
