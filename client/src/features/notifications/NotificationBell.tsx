import { Link } from '@tanstack/react-router';
import { isToday, isYesterday, format } from 'date-fns';
import { Bell, CheckCheck, CircleCheck, Info, Mail, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { NotificationDto, NotificationType } from '@approveit/shared';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { SkeletonList } from '@/components/ui/skeleton';
import { useMarkAllRead, useMarkRead, useNotifications } from '@/features/notifications/hooks';
import { cn } from '@/lib/utils';

const ICONS: Record<NotificationType, typeof Bell> = {
  REQUEST: Mail,
  DECISION: CircleCheck,
  DELEGATION: Info,
  SYSTEM: TriangleAlert,
};

const TONES: Record<NotificationType, string> = {
  REQUEST: 'bg-primary-50 text-primary-600',
  DECISION: 'bg-approved-soft text-approved',
  DELEGATION: 'bg-sent-soft text-sent',
  SYSTEM: 'bg-pending-soft text-pending',
};

const when = (iso: string) => {
  const date = new Date(iso);
  if (isToday(date)) return format(date, 'HH:mm');
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'd MMM');
};

const groupOf = (iso: string) => (isToday(new Date(iso)) ? 'Today' : 'Earlier');

function NotificationRow({ item, onRead }: { item: NotificationDto; onRead: () => void }) {
  const Icon = ICONS[item.type];
  const body = (
    <span className="flex flex-1 items-start gap-2.5 text-left">
      <span
        aria-hidden="true"
        className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', TONES[item.type])}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="flex-1">
        <span className="block text-body font-semibold text-ink">{item.title}</span>
        {item.body ? <span className="block text-small text-faint">{item.body}</span> : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-small text-faint">{when(item.createdAt)}</span>
        {item.read ? null : <span aria-hidden="true" className="size-1.5 rounded-full bg-primary-500" />}
      </span>
    </span>
  );

  return (
    <li>
      <div
        className={cn(
          'flex items-start gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-surface-100',
          !item.read && 'bg-primary-50/40',
        )}
      >
        {item.requestId ? (
          <Link
            to="/inbox/$id"
            params={{ id: item.requestId }}
            onClick={onRead}
            className="flex flex-1"
            aria-label={`${item.title}${item.read ? '' : ' · unread'}`}
          >
            {body}
          </Link>
        ) : (
          <button type="button" onClick={onRead} className="flex flex-1">
            {body}
          </button>
        )}
      </div>
    </li>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data, isPending, isError, error, refetch } = useNotifications();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  const items = data?.items ?? [];
  const unread = data?.unreadCount ?? 0;
  const badge = unread > 9 ? '9+' : String(unread);

  const groups = (['Today', 'Earlier'] as const)
    .map((label) => ({ label, items: items.filter((item) => groupOf(item.createdAt) === label) }))
    .filter((group) => group.items.length > 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <Bell aria-hidden="true" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-rejected px-1 text-[10px] leading-4 font-bold text-white"
            >
              {badge}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>

      <PopoverContent aria-label="Notifications">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-title font-semibold text-ink">Notifications</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => markAllRead.mutate()}
            disabled={unread === 0 || markAllRead.isPending}
          >
            <CheckCheck aria-hidden="true" />
            Mark all read
          </Button>
        </div>

        {isPending ? (
          <div className="p-3">
            <SkeletonList rows={3} label="Loading notifications" />
          </div>
        ) : isError ? (
          <ErrorState error={error} onRetry={() => void refetch()} className="border-0" />
        ) : items.length === 0 ? (
          <EmptyState variant="all-caught-up" className="border-0" />
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label} className="mb-1">
                <p className="label-caps px-2 py-1">{group.label}</p>
                <ul className="grid gap-0.5">
                  {group.items.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onRead={() => {
                        if (!item.read) markRead.mutate(item.id);
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
