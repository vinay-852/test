import { Drawer } from 'vaul';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Centred dialog on tablet and desktop, bottom sheet on phones — the pattern
 * the screens use for filters, decisions and comment sheets. Vaul is built on
 * Radix Dialog, so focus trap, Esc and aria-modal come for free.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  children,
  className,
}: ResponsiveDialogProps) {
  const isPhone = useMediaQuery('(max-width: 767px)');

  if (!isPhone) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={className}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
          {footer ? <DialogFooter>{footer}</DialogFooter> : null}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-ink/25" />
        <Drawer.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border border-line bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-e3',
            className,
          )}
        >
          <Drawer.Handle className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" />
          <Drawer.Title className="text-h3 font-semibold text-ink">{title}</Drawer.Title>
          {description ? (
            <Drawer.Description className="mt-0.5 text-body text-muted">{description}</Drawer.Description>
          ) : null}
          <div className="mt-3">{children}</div>
          {footer ? <div className="mt-4 flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
