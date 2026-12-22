import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { expenseSchema, type RequestDetailDto } from '@approveit/shared';
import type { z } from 'zod';
import { ApprovalPathPreview } from '@/components/molecules/ApprovalPathPreview';
import { Button } from '@/components/ui/button';
import { Field, describedBy } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { CalendarDays, IndianRupee, Tag } from 'lucide-react';
import { previewApprovalPath } from '@/lib/approvalPath';
import { formatMoney, todayIso } from '@/lib/format';

type ExpenseForm = z.infer<typeof expenseSchema>;

const HR_THRESHOLD_HINT = `Above ${formatMoney(5000)} adds an HR step`;

export interface ExpenseFormProps {
  managerName: string | null;
  requesterName: string;
  initial?: Pick<RequestDetailDto, 'dates' | 'reason' | 'category' | 'amount'>;
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (values: ExpenseForm) => void;
  onCancel: () => void;
}

export function ExpenseForm({
  managerName,
  requesterName,
  initial,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}: ExpenseFormProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      type: 'EXPENSE',
      category: initial?.category ?? '',
      amount: initial?.amount ?? ('' as unknown as number),
      expenseDate: initial?.dates.from ?? todayIso(),
      description: initial?.reason ?? '',
    },
  });

  const amount = Number(useWatch({ control, name: 'amount' }) ?? 0);
  const description = useWatch({ control, name: 'description' }) ?? '';
  const steps = previewApprovalPath({ type: 'EXPENSE', amount, hasManager: Boolean(managerName) });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-xl border border-line bg-surface p-4">
        <div className="grid gap-3">
          <Field
            id="expense-category"
            label="Category"
            required
            error={errors.category?.message}
            hint="Travel, meals, equipment…"
          >
            <Input
              id="expense-category"
              list="expense-categories"
              autoComplete="off"
              icon={<Tag />}
              placeholder="Travel"
              aria-invalid={Boolean(errors.category)}
              aria-describedby={describedBy('expense-category', errors.category?.message, 'Travel, meals, equipment…')}
              {...register('category')}
            />
            <datalist id="expense-categories">
              {['Travel', 'Meals', 'Equipment', 'Training', 'Client visit'].map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="amount" label="Amount (₹)" required error={errors.amount?.message} hint={HR_THRESHOLD_HINT}>
              <Input
                id="amount"
                type="number"
                inputMode="decimal"
                min={1}
                step="1"
                icon={<IndianRupee />}
                placeholder="5,400"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={describedBy('amount', errors.amount?.message, HR_THRESHOLD_HINT)}
                {...register('amount')}
              />
            </Field>

            <Field
              id="expenseDate"
              label="Expense date"
              required
              error={errors.expenseDate?.message}
              hint="Cannot be in the future"
            >
              <Input
                id="expenseDate"
                type="date"
                max={todayIso()}
                icon={<CalendarDays />}
                aria-invalid={Boolean(errors.expenseDate)}
                aria-describedby={describedBy('expenseDate', errors.expenseDate?.message, 'Cannot be in the future')}
                {...register('expenseDate')}
              />
            </Field>
          </div>

          <Field
            id="description"
            label="Description"
            required
            error={errors.description?.message}
            hint={`${description.length} / 250`}
          >
            <textarea
              id="description"
              rows={3}
              className="min-h-16 w-full rounded-md border border-line bg-surface px-3 py-2 text-body text-ink shadow-e1 placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy('description', errors.description?.message, `${description.length} / 250`)}
              {...register('description')}
            />
          </Field>
        </div>

        <p className="mt-2 text-small text-faint" aria-live="polite">
          {amount > 0
            ? `Claim of ${formatMoney(amount)} · ${steps.length} approval step${steps.length === 1 ? '' : 's'}`
            : 'The approval path preview updates as you type.'}
        </p>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="min-h-11" loading={submitting}>
            {submitLabel ?? 'Submit request'}
          </Button>
        </div>
      </form>

      <ApprovalPathPreview
        type="EXPENSE"
        requesterName={requesterName}
        steps={steps}
        hasManager={Boolean(managerName)}
        managerName={managerName}
        amount={amount}
      />
    </div>
  );
}
