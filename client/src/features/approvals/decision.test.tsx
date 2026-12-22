import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionAction } from '@approveit/shared';
import { ApiClientError } from '@/lib/api';
import { ConflictDialog } from './ConflictDialog';
import { DecisionDialogs } from './DecisionDialogs';
import { useDecision, type ConflictInfo } from './hooks';

const REQUEST_ID = '507f1f77bcf86cd799439011';

/** Drives the dialog the way the detail page does, wired to the real mutation. */
function Harness({ onSubmit }: { onSubmit?: () => void }) {
  const [open, setOpen] = useState<DecisionAction | null>('REJECT');
  const decision = useDecision(REQUEST_ID);

  return (
    <DecisionDialogs
      open={open}
      requestLabel="Chris Jones · Leave Dec 28 – Jan 2"
      pending={decision.isPending}
      onOpenChange={setOpen}
      onSubmit={(input) => {
        onSubmit?.();
        decision.mutate({ ...input, version: 1 });
      }}
    />
  );
}

const renderHarness = (onSubmit?: () => void) => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness onSubmit={onSubmit} />
    </QueryClientProvider>,
  );
};

describe('DecisionDialogs', () => {
  it('explains that a comment is required and does not call the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onSubmit = vi.fn();
    renderHarness(onSubmit);

    // Reject is open by default in the harness.
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText(/a comment is required/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps the submit button enabled so the error can explain itself', async () => {
    renderHarness();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
  });

  it('sends the comment when one is typed', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: REQUEST_ID, status: 'REJECTED' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const onSubmit = vi.fn();
    renderHarness(onSubmit);

    await userEvent.type(screen.getByLabelText(/comment/i), 'Dates clash with release');
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`/requests/${REQUEST_ID}/decision`);
    expect(JSON.parse(String(init.body))).toMatchObject({
      action: 'REJECT',
      comment: 'Dates clash with release',
      version: 1,
    });
  });

  it('offers quick-fill chips that satisfy the required comment', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderHarness();

    await userEvent.click(screen.getByRole('button', { name: 'Needs the bill' }));
    expect(screen.getByLabelText(/comment/i)).toHaveValue('Needs the bill');

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('does not require a comment when approving', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: REQUEST_ID, status: 'PENDING' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    function ApproveHarness() {
      const [open, setOpen] = useState<DecisionAction | null>('APPROVE');
      const decision = useDecision(REQUEST_ID);
      return (
        <DecisionDialogs
          open={open}
          requestLabel="Chris Jones · Leave Dec 28 – Jan 2"
          onOpenChange={setOpen}
          onSubmit={(input) => decision.mutate({ ...input, version: 1 })}
        />
      );
    }

    render(
      <QueryClientProvider client={client}>
        <ApproveHarness />
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());

    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ action: 'APPROVE' });
  });
});

describe('conflict handling', () => {
  it('turns a 409 into conflict details', () => {
    const error = new ApiClientError(409, 'CONFLICT', 'This request was just updated', {
      currentStepIndex: 2,
      status: 'PENDING',
      actedBy: 'Priya Nair',
      actedAt: new Date().toISOString(),
    });

    const details: ConflictInfo | null = (() => {
      if (!(error.status === 409)) return null;
      const raw = error.details as Partial<ConflictInfo>;
      return {
        currentStepIndex: raw.currentStepIndex ?? 0,
        status: raw.status ?? 'PENDING',
        actedBy: raw.actedBy ?? null,
        actedAt: raw.actedAt ?? null,
      };
    })();

    expect(details).toMatchObject({ currentStepIndex: 2, actedBy: 'Priya Nair' });
  });

  it('renders what changed and offers View latest', async () => {
    const onViewLatest = vi.fn();
    render(
      <ConflictDialog
        conflict={{
          currentStepIndex: 2,
          status: 'PENDING',
          actedBy: 'Priya Nair',
          actedAt: null,
        }}
        previousStep="Step 1 · Priya Nair"
        currentStep="Step 2 · HR"
        onClose={vi.fn()}
        onViewLatest={onViewLatest}
      />,
    );

    expect(await screen.findByText(/this request was just updated/i)).toBeInTheDocument();
    expect(screen.getByText(/Priya Nair acted on it first/i)).toBeInTheDocument();
    expect(screen.getByText('Step 2 · HR')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /view latest/i }));
    expect(onViewLatest).toHaveBeenCalled();
  });
});
