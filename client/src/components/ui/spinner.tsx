import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center justify-center gap-2 py-10 text-muted', className)}>
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      <span className="text-small">{label}…</span>
    </div>
  );
}

export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-page">
      <Spinner label={label} />
    </main>
  );
}
