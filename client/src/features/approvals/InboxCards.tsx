import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import type { InboxItem } from '@approveit/shared';
import { TypeBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { SlaRing } from './SlaRing';
import { summaryOf } from './inboxRows';

/** Mobile inbox: one card per request, tap to open. */
export function InboxCards({ items }: { items: InboxItem[] }) {
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to="/inbox/$id"
            params={{ id: item.id }}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors hover:bg-surface-50"
          >
            <SlaRing dueAt={item.currentStep.dueAt} timeoutHours={item.currentStep.timeoutHours} size={26} />
            <UserAvatar name={item.requester.name} className="size-6" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-body font-semibold text-ink">
                  {item.requester.name}
                </span>
                <TypeBadge type={item.type} />
              </div>
              <p className="truncate text-small text-faint">{summaryOf(item)}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
