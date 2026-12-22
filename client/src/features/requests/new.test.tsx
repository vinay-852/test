import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DateRangeForm } from './DateRangeForm';
import { ExpenseForm } from './ExpenseForm';

const renderForm = (ui: ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

const balance = { year: 2026, entitled: 20, used: 8, pending: 3, available: 9 };

const renderLeave = (overrides: Partial<Parameters<typeof DateRangeForm>[0]> = {}) =>
  renderForm(
    <DateRangeForm
      mode="LEAVE"
      managerName="Priya Nair"
      requesterName="Alex Smith"
      balance={balance}
      overlaps={[]}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      {...overrides}
    />,
  );

const pickRange = async (from: string, to: string) => {
  await userEvent.clear(screen.getByLabelText(/^from/i));
  await userEvent.type(screen.getByLabelText(/^from/i), from);
  await userEvent.clear(screen.getByLabelText(/^to/i));
  await userEvent.type(screen.getByLabelText(/^to/i), to);
};

describe('leave form', () => {
  it('computes working days and skips weekends', async () => {
    renderLeave();

    // 21 Dec 2026 is a Monday, 25 Dec a Friday → 5 working days.
    await pickRange('2026-12-21', '2026-12-25');

    expect(await screen.findByText('5 working days')).toBeInTheDocument();
    expect(screen.getByText(/available 9 → 4 days/i)).toBeInTheDocument();
  });

  it('warns when the range overlaps existing leave', async () => {
    renderLeave({ overlaps: [{ from: '2026-12-24', to: '2026-12-28' }] });

    await pickRange('2026-12-21', '2026-12-25');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/overlap/i);
    expect(alert).toHaveTextContent(/existing leave/i);
  });

  it('adds the HR step to the path preview above three working days', async () => {
    renderLeave();

    await pickRange('2026-12-21', '2026-12-22');
    expect(screen.queryByText(/Step 2 · HR/)).not.toBeInTheDocument();

    await pickRange('2026-12-21', '2026-12-24');

    expect(await screen.findByText(/Step 2 · HR/)).toBeInTheDocument();
    expect(screen.getByText(/Added: days > 3/)).toBeInTheDocument();
    expect(screen.getByText(/Step 1 · Priya Nair/)).toBeInTheDocument();
  });

  it('blocks submission without a reason and keeps the field labelled', async () => {
    const onSubmit = vi.fn();
    renderLeave({ onSubmit });

    await pickRange('2026-12-21', '2026-12-22');
    await userEvent.click(screen.getByRole('button', { name: /submit request/i }));

    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/reason/i)).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('expense form', () => {
  it('previews an HR step above ₹5,000', async () => {
    renderForm(
      <ExpenseForm managerName="Priya Nair" requesterName="Alex Smith" onSubmit={vi.fn()} onCancel={vi.fn()} />,
    );

    await userEvent.type(screen.getByLabelText(/amount/i), '5400');
    expect(await screen.findByText(/Step 2 · HR/)).toBeInTheDocument();
    expect(screen.getByText(/Added: amount > ₹5,000/)).toBeInTheDocument();
  });
});
