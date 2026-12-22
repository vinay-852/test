import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <TooltipProvider delayDuration={200}>
        <Outlet />
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  );
}

function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-page p-6 text-center">
      <div className="rounded-2xl border border-line bg-surface p-10 shadow-e2">
        <p className="text-display font-extrabold tracking-tight text-faint">404</p>
        <h1 className="mt-2 text-h2 font-bold text-ink">Page not found</h1>
        <p className="mt-1 text-body text-muted">The page may have moved, or the link is incorrect.</p>
        <Link
          to="/login"
          className="mt-6 inline-flex h-9 items-center rounded-md bg-primary-500 px-4 text-body font-semibold text-white hover:bg-primary-600 dark:text-[#0f1013]"
        >
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
