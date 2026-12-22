import { Link, useRouterState } from '@tanstack/react-router';
import { CheckCircle2, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RoleBadge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/ui/avatar';
import { useAuth } from '@/features/auth/useAuth';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { NAV_ITEMS } from '@/lib/navigation';
import { cn } from '@/lib/utils';

export function NavBar() {
  const { user, logout } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  // The drawer remembers the path it was opened on, so navigating closes it
  // without an effect: a new pathname means the menu is no longer current.
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const open = menuPath === pathname;
  const setOpen = (next: boolean) => setMenuPath(next ? pathname : null);

  if (!user) return null;
  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-expanded={open}
          aria-controls="primary-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </Button>

        <Link to="/dashboard" className="mr-2 flex items-center gap-2 text-title font-extrabold text-ink">
          <span className="grid size-7 place-items-center rounded-lg bg-primary-500 text-white dark:text-[#0f1013]" aria-hidden="true">
            <CheckCircle2 className="size-4" />
          </span>
          Approvelt
        </Link>

        <nav id="primary-nav" aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {items.map((item) => {
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-body font-semibold text-muted transition-colors hover:bg-surface-100 hover:text-ink',
                  active && 'bg-primary-50 text-primary-600 hover:bg-primary-50 hover:text-primary-600',
                )}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            {resolvedTheme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>

          <NotificationBell />

          <RoleBadge role={user.role} className="hidden sm:inline-flex" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Account menu for ${user.name}`}>
                <UserAvatar name={user.name} className="size-7" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                <span className="block text-body font-semibold text-ink">{user.name}</span>
                <span className="block text-small">{user.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={logout}>
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {open ? (
        <nav aria-label="Primary mobile" className="border-t border-line-2 bg-surface px-4 pb-3 lg:hidden">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-2 rounded-md px-2 py-2.5 text-body font-semibold text-ink-2 hover:bg-surface-100"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
