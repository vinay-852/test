import { Link } from '@tanstack/react-router';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { format, parseISO } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import type { InboxItem } from '@approveit/shared';
import { TypeBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SlaRing } from './SlaRing';
import { summaryOf, waitingAt } from './inboxRows';

const columnHelper = createColumnHelper<InboxItem>();

const columns = [
  columnHelper.accessor((row) => row.dueAt, {
    id: 'timeLeft',
    header: 'Time left',
    cell: (info) => (
      <SlaRing dueAt={info.row.original.currentStep.dueAt} timeoutHours={info.row.original.currentStep.timeoutHours} />
    ),
  }),
  columnHelper.accessor((row) => row.requester.name, {
    id: 'requester',
    header: 'Requested by',
    cell: (info) => (
      <span className="flex items-center gap-2">
        <UserAvatar name={info.row.original.requester.name} className="size-6" />
        <span className="font-semibold text-ink">{info.row.original.requester.name}</span>
        {info.row.original.onBehalfOf ? (
          <span className="rounded-full bg-sent-soft px-1.5 py-0.5 text-label font-semibold text-sent">
            on behalf of {info.row.original.onBehalfOf.name}
          </span>
        ) : null}
      </span>
    ),
  }),
  columnHelper.accessor('type', {
    id: 'type',
    header: 'Type',
    cell: (info) => <TypeBadge type={info.getValue()} />,
  }),
  columnHelper.accessor((row) => summaryOf(row), {
    id: 'summary',
    header: 'Summary',
    cell: (info) => <span className="text-ink-2">{info.getValue()}</span>,
  }),
  columnHelper.accessor((row) => waitingAt(row), {
    id: 'waitingAt',
    header: 'Waiting at',
    cell: (info) => <span className="text-faint">{info.getValue()}</span>,
  }),
  columnHelper.accessor('raisedAt', {
    id: 'raised',
    header: 'Raised',
    cell: (info) => (
      <span className="text-faint">{format(parseISO(info.getValue()), 'd MMM')}</span>
    ),
  }),
  columnHelper.display({
    id: 'action',
    header: '',
    cell: (info) => (
      <Button variant="secondary" size="sm" asChild>
        <Link to="/inbox/$id" params={{ id: info.row.original.id }}>
          Review
          <ChevronRight aria-hidden="true" />
        </Link>
      </Button>
    ),
  }),
];

interface InboxTableProps {
  items: InboxItem[];
  /** Index of the keyboard-selected row. */
  activeIndex: number;
  onActivate: (index: number) => void;
}

/** Desktop inbox: a dense table with the SLA ring in the first column. */
export function InboxTable({ items, activeIndex, onActivate }: InboxTableProps) {
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-body">
        <caption className="sr-only">Requests waiting on you, longest waiting first</caption>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-b border-line text-left">
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-2 py-2 text-label font-semibold tracking-wide text-faint uppercase"
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row, index) => (
            <tr
              key={row.id}
              aria-selected={index === activeIndex}
              onMouseEnter={() => onActivate(index)}
              className={cn(
                'border-b border-line-2 transition-colors',
                index === activeIndex ? 'bg-primary-50/50' : 'hover:bg-surface-50',
              )}
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-2 py-2.5 align-middle">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
