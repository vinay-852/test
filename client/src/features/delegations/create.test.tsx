import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CreateDelegationInput, DelegationCandidate, DelegationConflictDetails } from '@approveit/shared';
import { CreateDelegationDialog } from './CreateDelegationDialog';
import { circularFrom, useCreateDelegation } from './hooks';

const ISHA = '507f1f77bcf86cd799439011';
const RAHUL = '507f1f77bcf86cd799439012';

const candidates: DelegationCandidate[] = [
  { id: ISHA, name: 'Isha Rao', role: 'HR' },
  { id: RAHUL, name: 'Rahul Menon', role: 'MANAGER' },
];

const createdDelegation = {
  id: '507f1f77bcf86cd799439013',
  fromUser: { id: '507f1f77bcf86cd799439010', name: 'Priya Nair', role: 'MANAGER' as const },
  toUser: { id: ISHA, name: 'Isha Rao', role: 'HR' as const },
  from: '2026-12-26',
  to: '2026-12-28',
  status: 'SCHEDULED' as const,
  usedCount: 0,
  createdAt: '2026-12-20T09:00:00.000Z',
};

const json = (data: unknown, status = 201) =>
  new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const conflictResponse = () =>
  new Response(
    JSON.stringify({
      success: false,
      error: {
        code: 'CONFLICT',
        message:
          'Circular delegation. Isha Rao already delegates to you from Dec 28 – Jan 3. Choose another delegate or dates.',
        details: {
          reason: 'CIRCULAR',
          personName: 'Isha Rao',
          existingFrom: '2026-12-28',
          existingTo: '2027-01-03',
        },
      },
    }),
    { status: 409, headers: { 'Content-Type': 'application/json' } },
  );

/**
 * Drives the dialog the way the page does: the page holds the conflict, the
 * dialog renders it, the mutation makes the request.
 */
function Harness({ onSubmit }: { onSubmit?: (values: CreateDelegationInput) => void }) {
  const [open, setOpen] = useState(true);
  const [conflict, setConflict] = useState<DelegationConflictDetails | null>(null);
  const create = useCreateDelegation();

  return (
    <CreateDelegationDialog
      open={open}
      onOpenChange={setOpen}
      candidates={candidates}
      submitting={create.isPending}
      conflict={conflict}
      onSubmit={(values) => {
        onSubmit?.(values);
        create.mutate(values, {
          onSuccess: () => setOpen(false),
          onError: (error) => setConflict(circularFrom(error)),
        });
      }}
      onDismissConflict={() => setConflict(null)}
    />
  );
}

const renderHarness = (props: { onSubmit?: (values: CreateDelegationInput) => void } = {}) => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness {...props} />
    </QueryClientProvider>,
  );
};

/** Radix Select: open the trigger, then click the option by name. */
const pickDelegate = async (name: RegExp) => {
  await userEvent.click(screen.getByLabelText('Delegate'));
  await userEvent.click(await screen.findByRole('option', { name }));
};

const setDates = async (from: string, to: string) => {
  const fromField = screen.getByLabelText(/^from/i);
  const toField = screen.getByLabelText(/^to/i);
  await userEvent.clear(fromField);
  await userEvent.type(fromField, from);
  await userEvent.clear(toField);
  await userEvent.type(toField, to);
};

const submitButton = () => screen.getByRole('button', { name: /create delegation/i });

describe('CreateDelegationDialog', () => {
  it('explains a missing delegate and does not call the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onSubmit = vi.fn();
    renderHarness({ onSubmit });

    await setDates('2026-12-26', '2026-12-28');
    await userEvent.click(submitButton());

    // The picker starts empty, so the id is not an ObjectId yet.
    expect(await screen.findByText(/invalid id/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Delegate')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses an end date before the start and does not call the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onSubmit = vi.fn();
    renderHarness({ onSubmit });

    await pickDelegate(/Isha Rao/);
    await setDates('2026-12-28', '2026-12-26');
    await userEvent.click(submitButton());

    expect(await screen.findByText(/end date cannot be before the start date/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('calls the API once with the chosen delegate and window', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(createdDelegation));
    const onSubmit = vi.fn();
    renderHarness({ onSubmit });

    await pickDelegate(/Isha Rao/);
    await setDates('2026-12-26', '2026-12-28');
    await userEvent.click(submitButton());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ toUserId: ISHA, from: '2026-12-26', to: '2026-12-28' });

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/delegations');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      toUserId: ISHA,
      from: '2026-12-26',
      to: '2026-12-28',
    });
  });

  it('shows the circular-delegation rule violation inline and makes no second request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(conflictResponse());
    const onSubmit = vi.fn();
    renderHarness({ onSubmit });

    await pickDelegate(/Isha Rao/);
    await setDates('2026-12-26', '2026-12-28');
    await userEvent.click(submitButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/circular delegation/i);
    expect(alert).toHaveTextContent(/Isha Rao/);
    expect(alert).toHaveTextContent(/Dec 28 – Jan 3/);

    // The dialog stayed open, so the user can fix it — and nothing was retried.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
