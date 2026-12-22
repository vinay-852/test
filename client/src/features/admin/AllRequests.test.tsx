import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RequestDto } from '@approveit/shared';
import { AllRequests } from './AllRequests';

const row: RequestDto = {
  id: '507f1f77bcf86cd799439011',
  type: 'LEAVE',
  status: 'PENDING',
  requester: { id: '507f1f77bcf86cd799439012', name: 'Alex Smith' },
  category: 'CASUAL',
  dates: { from: '2027-03-01', to: '2027-03-05', workingDays: 5 },
  amount: null,
  reason: 'Family function',
  currentStep: {
    index: 1,
    total: 2,
    approver: { id: '507f1f77bcf86cd799439013', name: 'Priya Nair', role: 'Manager' },
    dueAt: new Date().toISOString(),
    timeoutHours: 48,
  },
  steps: [],
  balanceImpact: '5 days held while pending',
  raisedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  canWithdraw: true,
  canCancel: false,
  canEdit: false,
};

const renderList = (onOpen = vi.fn()) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AllRequests query={{ page: 1, pageSize: 20 }} onQueryChange={vi.fn()} onClear={vi.fn()} onOpen={onOpen} />
    </QueryClientProvider>,
  );
  return onOpen;
};

describe('AllRequests', () => {
  it('renders the rows from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { items: [row], page: 1, pageSize: 20, total: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    renderList();
    expect(await screen.findByText('Alex Smith')).toBeInTheDocument();
  });

  it('opens a request with exactly its id, so the detail route does not break', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { items: [row], page: 1, pageSize: 20, total: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const onOpen = renderList();
    const [openButton] = await screen.findAllByRole('button', { name: /^open/i });
    await userEvent.click(openButton!);
    expect(onOpen).toHaveBeenCalledWith(row.id);
  });

  it('shows a retryable error when the list fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'Server exploded' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong|server exploded/i);
  });
});
