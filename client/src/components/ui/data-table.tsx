import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type OnChangeFn,
  type Row,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown, Columns3 } from 'lucide-react';
import type { ReactNode } from 'react';
import { ErrorState } from '@/components/ui/async-state';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  /** Accessible name for the table. */
  label: string;
  sorting: SortingState;
  onSortingChange: (sorting: SortingState) => void;
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  className?: string;
  /** Loading and error states keep the table's frame so nothing jumps. */
  isPending?: boolean;
  isError?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

/**
 * Semantic, sortable table. Sorting is manual (the server sorts), so headers
 * carry `aria-sort` and a text label — never colour alone.
 */
export function DataTable<T>({
  data,
  columns,
  label,
  sorting,
  onSortingChange,
  columnVisibility,
  onColumnVisibilityChange,
  getRowId,
  onRowClick,
  empty,
  isPending = false,
  isError = false,
  error,
  onRetry,
  className,
}: DataTableProps<T>) {
  const table = useReactTable<T>({
    data,
    columns,
    state: { sorting, ...(columnVisibility ? { columnVisibility } : {}) },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      onSortingChange(next);
    },
    ...(onColumnVisibilityChange ? { onColumnVisibilityChange } : {}),
    getCoreRowModel: getCoreRowModel<T>(),
    manualSorting: true,
    manualPagination: true,
    manualFiltering: true,
    getRowId: (row: T) => getRowId(row as T),
  });

  const sortableHeaders = table.getFlatHeaders().filter((header) => header.column.getCanSort());

  return (
    <div className={cn('relative', className)}>
      {onColumnVisibilityChange && sortableHeaders.length > 0 ? (
        <div className="mb-2 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="sm" className="min-h-9">
                <Columns3 aria-hidden="true" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Show columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {table
                .getAllColumns()
                .filter((column) => column.getCanHide())
                .map((column) => (
                  <DropdownMenuItem
                    key={column.id}
                    onSelect={(event) => {
                      event.preventDefault();
                      column.toggleVisibility(!column.getIsVisible());
                    }}
                  >
                    <span aria-hidden="true" className="w-4 text-primary-600">
                      {column.getIsVisible() ? '✓' : ''}
                    </span>
                    {String(column.columnDef.header ?? column.id)}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}

      {isPending ? (
        <div className="p-2">
          <SkeletonList rows={5} label={`Loading ${label.toLowerCase()}`} />
        </div>
      ) : isError ? (
        <ErrorState error={error} onRetry={onRetry} className="border-0" />
      ) : data.length === 0 ? (
        empty
      ) : (
        <Table aria-label={label}>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : canSort ? 'none' : undefined}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm text-left font-bold uppercase hover:text-ink-2"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3" aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3" aria-hidden="true" />
                          ) : (
                            <ChevronsUpDown className="size-3 opacity-50" aria-hidden="true" />
                          )}
                          <span className="sr-only">
                            {sorted === 'asc' ? '(sorted ascending)' : sorted === 'desc' ? '(sorted descending)' : '(not sorted)'}
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                tabIndex={onRowClick ? 0 : undefined}
                className={onRowClick ? 'cursor-pointer' : undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onRowClick(row.original);
                        }
                      }
                    : undefined
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

export interface CardListProps<T> {
  data: T[];
  renderCard: (item: T) => ReactNode;
  getKey: (item: T) => string;
  label: string;
  empty?: ReactNode;
  className?: string;
}

/** Below 768 px the same rows become tappable cards. */
export function CardList<T>({ data, renderCard, getKey, label, empty, className }: CardListProps<T>) {
  if (data.length === 0) return <>{empty}</>;
  return (
    <ul aria-label={label} className={cn('grid gap-2 md:hidden', className)}>
      {data.map((item) => (
        <li key={getKey(item)}>{renderCard(item)}</li>
      ))}
    </ul>
  );
}

export type { Row };
