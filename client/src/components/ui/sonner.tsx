import { useTheme } from 'next-themes';
import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <SonnerToaster
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-right"
      visibleToasts={3}
      duration={5000}
      closeButton
      richColors={false}
      toastOptions={{
        classNames: {
          toast: 'rounded-lg border border-line bg-surface text-ink shadow-e3 text-body',
          description: 'text-muted',
          actionButton: 'bg-primary-500 text-white dark:text-[#0f1013]',
        },
      }}
    />
  );
}
