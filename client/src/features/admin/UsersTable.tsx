import { zodResolver } from '@hookform/resolvers/zod';
import type { ColumnDef } from '@tanstack/react-table';
import { PencilLine, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ROLES,
  updateUserSchema,
  type Role,
  type UpdateUserInput,
  type UserListItemDto,
} from '@approveit/shared';
import { UserAvatar } from '@/components/ui/avatar';
import { RoleBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/async-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SkeletonList } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api';
import { useUpdateUser, useUsers } from './hooks';
import { ReportingTreePicker } from './ReportingTreePicker';

const ROLE_LABEL: Record<Role, string> = {
  EMPLOYEE: 'Employee',
  MANAGER: 'Manager',
  HR: 'HR',
  ADMIN: 'Admin',
};

const pageSize = 20;

interface EditDialogProps {
  user: UserListItemDto | null;
  onClose: () => void;
}

function EditUserDialog({ user, onClose }: EditDialogProps) {
  const update = useUpdateUser();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      role: user?.role ?? 'EMPLOYEE',
      managerId: user?.managerId ?? null,
      leaveEntitled: user?.leaveEntitled ?? 20,
    },
  });
  const { control, handleSubmit, setValue, watch, formState } = form;
  const managerId = watch('managerId');

  const submit = handleSubmit((values) => {
    if (!user) return;
    setServerError(null);
    update.mutate(
      { id: user.id, input: values },
      {
        onSuccess: () => onClose(),
        onError: (error) =>
          setServerError(error instanceof ApiClientError ? error.message : 'Could not update the user.'),
      },
    );
  });

  return (
    <Dialog open={Boolean(user)} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {user?.name}</DialogTitle>
          <DialogDescription>Role, reporting manager and leave entitlement.</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-3">
          <Field id="user-role" label="Role" required>
            <Controller
              control={control}
              name="role"
              render={({ field }) => (
                <Select value={field.value} onValueChange={(value) => field.onChange(value as Role)}>
                  <SelectTrigger id="user-role">
                    <SelectValue>{ROLE_LABEL[field.value]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>

          <Field
            id="user-leave"
            label="Leave entitled (days)"
            required
            error={formState.errors.leaveEntitled?.message}
          >
            <Controller
              control={control}
              name="leaveEntitled"
              render={({ field }) => (
                <Input
                  id="user-leave"
                  type="number"
                  min={0}
                  max={365}
                  value={field.value}
                  aria-invalid={Boolean(formState.errors.leaveEntitled)}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                />
              )}
            />
          </Field>

          <div>
            <p className="mb-1.5 text-small font-semibold text-ink-2">Reporting manager</p>
            <ReportingTreePicker
              userId={user?.id ?? null}
              value={managerId}
              onSelect={(next) => setValue('managerId', next, { shouldDirty: true })}
            />
          </div>

          {serverError ? (
            <p role="alert" className="text-small font-semibold text-rejected">
              {serverError}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={update.isPending}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Admin user table (FR-08): role, reporting manager and leave entitlement per person. */
export function UsersTable() {
  const [term, setTerm] = useState('');
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<UserListItemDto | null>(null);

  const query = useMemo(
    () => ({
      page,
      pageSize,
      ...(term.trim() ? { search: term.trim() } : {}),
      ...(role === 'ALL' ? {} : { role }),
    }),
    [page, term, role],
  );

  const list = useUsers(query);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const columns = useMemo<ColumnDef<UserListItemDto, unknown>[]>(
    () => [
      {
        id: 'name',
        header: 'Person',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <UserAvatar name={row.original.name} className="size-7" />
            <div className="min-w-0">
              <span className="block truncate font-semibold text-ink">{row.original.name}</span>
              <span className="block truncate text-small text-faint">{row.original.email}</span>
            </div>
          </div>
        ),
      },
      {
        id: 'role',
        header: 'Role',
        enableSorting: false,
        cell: ({ row }) => <RoleBadge role={row.original.role} />,
      },
      {
        id: 'manager',
        header: 'Reports to',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.managerName ? (
            <span className="text-body text-ink-2">{row.original.managerName}</span>
          ) : (
            <span className="text-small text-faint">Not assigned</span>
          ),
      },
      {
        id: 'leave',
        header: 'Leave entitled',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.leaveEntitled === null ? (
            <span className="text-small text-faint">—</span>
          ) : (
            <span className="tabular-nums">
              {row.original.leaveEntitled} days
              {row.original.leaveUsed !== null ? (
                <span className="block text-small text-faint">{row.original.leaveUsed} used</span>
              ) : null}
            </span>
          ),
      },
      {
        id: 'edit',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            className="min-h-9"
            aria-label={`Edit ${row.original.name}`}
            onClick={() => setEditing(row.original)}
          >
            <PencilLine aria-hidden="true" />
            Edit
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="relative w-full max-w-[240px]"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
          }}
        >
          <label htmlFor="user-search" className="sr-only">
            Search people
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint"
          />
          <Input
            id="user-search"
            type="search"
            value={term}
            placeholder="Search people…"
            className="pl-8"
            onChange={(event) => {
              setTerm(event.target.value);
              setPage(1);
            }}
          />
        </form>

        <label className="sr-only" htmlFor="user-role-filter">
          Filter by role
        </label>
        <select
          id="user-role-filter"
          value={role}
          onChange={(event) => {
            setRole(event.target.value as Role | 'ALL');
            setPage(1);
          }}
          className="h-10 rounded-md border border-line bg-surface px-3 text-small font-semibold text-ink-2"
        >
          <option value="ALL">All roles</option>
          {ROLES.map((option) => (
            <option key={option} value={option}>
              {ROLE_LABEL[option]}
            </option>
          ))}
        </select>

        <span className="ml-auto text-small text-faint" aria-live="polite">
          {list.isPending ? 'Loading…' : `${total} ${total === 1 ? 'person' : 'people'}`}
        </span>
      </div>

      <Card className="p-3 sm:p-4">
        {list.isPending ? (
          <SkeletonList rows={5} label="Loading people" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <DataTable
            data={items}
            columns={columns}
            label="People"
            getRowId={(row) => row.id}
            sorting={[]}
            onSortingChange={() => undefined}
            empty={
              <EmptyState variant="no-results" description="Try a different search or role." />
            }
          />
        )}

        {pageCount > 1 ? (
          <nav aria-label="User pages" className="mt-3 flex items-center justify-between gap-2">
            <span className="text-small text-faint">
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ‹ Previous
              </Button>
              <span className="px-2 text-small font-semibold text-ink">
                Page {page} of {pageCount}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pageCount}
                onClick={() => setPage(page + 1)}
              >
                Next ›
              </Button>
            </div>
          </nav>
        ) : null}
      </Card>

      {editing ? <EditUserDialog user={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}
