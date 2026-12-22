import { useNavigate, createFileRoute } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { InboxQuery, InboxTab, RequestType } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useInbox } from '@/features/approvals/hooks';
import { InboxCards } from '@/features/approvals/InboxCards';
import { InboxTable } from '@/features/approvals/InboxTable';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/inbox/')({
  head: () => ({ meta: [{ title: 'Inbox · Approvelt' }] }),
  component: InboxPage,
});

const TYPES: { value: RequestType | undefined; label: string }[] = [
  { value: undefined, label: 'All types' },
  { value: 'LEAVE', label: 'Leave' },
  { value: 'WFH', label: 'WFH' },
  { value: 'EXPENSE', label: 'Expense' },
];

const TABS: { value: InboxTab; label: string }[] = [
  { value: 'waiting', label: 'Waiting for me' },
  { value: 'delegated', label: 'Delegated to me' },
  { value: 'decided', label: 'Decided' },
];

function InboxPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<InboxTab>('waiting');
  const [type, setType] = useState<RequestType | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'longest' | 'newest'>('longest');
  const [activeIndex, setActiveIndex] = useState(0);

  const query = useMemo<InboxQuery>(
    () => ({ page: 1, pageSize: 20, tab, sort, type, search: search || undefined }),
    [tab, sort, type, search],
  );

  const { data, isPending, isError } = useInbox(query);
  const items = data?.items ?? [];
  const counts = data?.counts;

  useEffect(() => setActiveIndex(0), [tab, type, search]);

  // J/K move the selection, Enter opens the highlighted row.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'j' || event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((index) => Math.min(items.length - 1, index + 1));
      } else if (event.key === 'k' || event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
      } else if (event.key === 'Enter') {
        const item = items[activeIndex];
        if (item) {
          event.preventDefault();
          void navigate({ to: '/inbox/$id', params: { id: item.id } });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, activeIndex, navigate]);

  const tabCount = (value: InboxTab) =>
    value === 'waiting' ? counts?.waiting : value === 'delegated' ? counts?.delegated : counts?.decided;

  return (
    <>
      <PageHeader
        title="Approval inbox"
        description={
          counts
            ? `${counts.waiting} waiting${counts.over24h > 0 ? ` · ${counts.over24h} over 24 hours` : ''}`
            : 'Requests waiting on you, longest waiting first.'
        }
        action={
          <p className="hidden items-center gap-1.5 text-small text-faint sm:flex">
            <kbd className="rounded border border-line px-1.5 py-0.5">J</kbd>
            <kbd className="rounded border border-line px-1.5 py-0.5">K</kbd> move
            <kbd className="rounded border border-line px-1.5 py-0.5">Enter</kbd> open
          </p>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as InboxTab)}>
        <TabsList aria-label="Inbox views">
          {TABS.map((entry) => (
            <TabsTrigger key={entry.value} value={entry.value}>
              {entry.label}
              {tabCount(entry.value) ? (
                <span className="ml-1.5 rounded-full bg-surface-200 px-1.5 text-label font-bold text-ink-2">
                  {tabCount(entry.value)}
                </span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="my-3 flex flex-wrap items-center gap-2">
          <div className="relative max-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search requester…"
              aria-label="Search by requester"
              className="h-8 pl-8"
            />
          </div>

          {TYPES.map((entry) => (
            <button
              key={entry.label}
              type="button"
              aria-pressed={type === entry.value}
              onClick={() => setType(entry.value)}
              className={cn(
                'rounded-full border border-line px-2.5 py-1 text-small font-semibold text-muted hover:bg-surface-100',
                type === entry.value && 'border-primary-300 bg-primary-50 text-primary-600',
              )}
            >
              {entry.label}
            </button>
          ))}

          <Button
            variant="secondary"
            size="sm"
            className="ml-auto"
            onClick={() => setSort((value) => (value === 'longest' ? 'newest' : 'longest'))}
          >
            {sort === 'longest' ? 'Longest waiting' : 'Newest first'}
          </Button>
        </div>

        {TABS.map((entry) => (
          <TabsContent key={entry.value} value={entry.value}>
            {isPending ? (
              <Card>
                <Spinner label="Loading your inbox" />
              </Card>
            ) : isError ? (
              <Card>
                <p className="text-body text-rejected">
                  Could not load your inbox. Check the connection and try again.
                </p>
              </Card>
            ) : items.length === 0 ? (
              <EmptyState tab={entry.value} onClear={() => {
                setType(undefined);
                setSearch('');
              }} />
            ) : (
              <Card className="p-0">
                <div className="hidden md:block">
                  <InboxTable items={items} activeIndex={activeIndex} onActivate={setActiveIndex} />
                </div>
                <div className="p-3 md:hidden">
                  <InboxCards items={items} />
                </div>
              </Card>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function EmptyState({ tab, onClear }: { tab: InboxTab; onClear: () => void }) {
  const copy =
    tab === 'waiting'
      ? { title: 'Nothing waiting on you', body: 'New requests will appear here.' }
      : tab === 'delegated'
        ? { title: 'No delegated requests', body: 'Requests your colleagues delegate to you land here.' }
        : { title: 'Nothing decided yet', body: 'Requests you have acted on will be listed here.' };

  return (
    <Card className="py-10 text-center">
      <div
        aria-hidden="true"
        className="mx-auto grid size-16 place-items-center rounded-full bg-primary-50 text-h2 text-primary-500"
      >
        ✓
      </div>
      <p className="mt-3 text-title font-semibold text-ink">{copy.title}</p>
      <p className="mt-0.5 text-small text-faint">{copy.body}</p>
      {tab === 'waiting' ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </Card>
  );
}
