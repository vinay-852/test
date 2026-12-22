import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { NavBar } from '@/components/organisms/NavBar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-e2"
      >
        Skip to content
      </a>
      <NavBar />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        {children}
      </main>
      <footer className="border-t border-line-2 bg-surface">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-3 text-small text-faint sm:px-6 lg:px-8">
          <span>Approvelt</span>
          <Link to="/dashboard" className="hover:text-ink">
            Dashboard
          </Link>
        </div>
      </footer>
    </div>
  );
}
