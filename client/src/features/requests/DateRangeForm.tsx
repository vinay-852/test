import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, Info, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import {
  LEAVE_CATEGORIES,
  leaveSchema,
  wfhSchema,
  type LeaveCategory,
  type RequestDetailDto,
} from '@approveit/shared';
import { ApprovalPathPreview } from '@/components/molecules/ApprovalPathPreview';
import { LeaveBalance } from '@/components/molecules/LeaveBalance';
import { Button } from '@/components/ui/button';
import { Field, describedBy } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { previewApprovalPath } from '@/lib/approvalPath';
import { countWorkingDays, formatDayRange, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DateRangePicker } from './DateRangePicker';

const CATEGORY_LABEL: Record<LeaveCategory, string> = {
  CASUAL: 'Casual leave',
  ANNUAL: 'Annual leave',
  SICK: 'Sick leave',
  UNPAID: 'Unpaid leave',
};

type LeaveForm = z.infer<typeof leaveSchema>;
type WfhForm = z.infer<typeof wfhSchema>;

export interface DateRangeFormProps {
  mode: 'LEAVE' | 'WFH';
  managerName: string | null;
  requesterName: string;
  balance?: { entitled: number; used: number; pending: number; available: number; year: number } | undefined;
  /** Existing leave ranges that clash with the selection. */
  overlaps: { from: string; to: string }[];
  initial?: Pick<RequestDetailDto, 'dates' | 'reason' | 'category'>;
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (values: LeaveForm | WfhForm) => void;
  onCancel: () => void;
}

/**
 * Leave and WFH share a shape, so one form renders both. The live chips under
 * the date fields carry the meaning (working days, overlap) in words.
 */
export function DateRangeForm({
  mode,
  managerName,
  requesterName,
  balance,
  overlaps,
  initial,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}: DateRangeFormProps) {
  const isLeave = mode === 'LEAVE';
  const [calendarOpen, setCalendarOpen] = useState(false);

  const schema = isLeave ? leaveSchema : wfhSchema;
  const form = useForm<LeaveForm | WfhForm>({
    resolver: zodResolver(schema as z.ZodType<LeaveForm | WfhForm>),
    defaultValues: isLeave
      ? {
          type: 'LEAVE',
          category: (initial?.category as LeaveCategory | undefined) ?? 'CASUAL',
          from: initial?.dates.from ?? '',
          to: initial?.dates.to ?? '',
          reason: initial?.reason ?? '',
        }
      : {
          type: 'WFH',
          from: initial?.dates.from ?? '',
          to: initial?.dates.to ?? '',
          reason: initial?.reason ?? '',
        },
  });
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = form;
  const from = useWatch({ control, name: 'from' }) as string | undefined;
  const to = useWatch({ control, name: 'to' }) as string | undefined;
  const reason = (useWatch({ control, name: 'reason' }) ?? '') as string;
  const workingDays = countWorkingDays(from ?? '', to ?? '');
  const categoryError = isLeave
    ? (form.formState.errors as Record<string, { message?: string } | undefined>).category?.message
    : undefined;

  const overlapping = useMemo(
    () => overlaps.filter((range) => from && to && from <= range.to && to >= range.from),
    [overlaps, from, to],
  );
  const overlapDays = overlapping.reduce(
    (total, range) => total + countWorkingDays(range.from, range.to),
    0,
  );

  const steps = previewApprovalPath({
    type: mode,
    workingDays,
    hasManager: Boolean(managerName),
  });

  const rangeLabel = from && to ? formatDayRange(from, to) : 'Pick the dates';

  const submit = handleSubmit((values) => onSubmit(values));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      <form onSubmit={submit} noValidate className="rounded-xl border border-line bg-surface p-4">
        {isLeave ? (
          <div className="mb-3">
            <Field id="category" label="Category" required error={categoryError}>
              <Controller
                control={control}
                name={'category' as never}
                render={({ field }) => (
                  <Select
                    value={(field.value as LeaveCategory | undefined) ?? 'CASUAL'}
                    onValueChange={(value) => field.onChange(value)}
                  >
                    <SelectTrigger
                      id="category"
                      aria-invalid={Boolean(categoryError)}
                      aria-describedby={describedBy('category', categoryError)}
                    >
                      <SelectValue placeholder="Choose a category">
                        {CATEGORY_LABEL[((field.value as LeaveCategory | undefined) ?? 'CASUAL') as LeaveCategory]}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {LEAVE_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {CATEGORY_LABEL[category]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="from" label="From" required error={errors.from?.message}>
            <Input
              id="from"
              type="date"
              min={todayIso()}
              icon={<CalendarDays />}
              aria-invalid={Boolean(errors.from)}
              aria-describedby={describedBy('from', errors.from?.message, 'The first day of the range')}
              {...register('from')}
            />
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="secondary" size="sm" className="mt-1 w-fit">
                  <CalendarDays aria-hidden="true" />
                  {from && to ? rangeLabel : 'Pick a range on the calendar'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-2" aria-label="Choose the date range">
                <DateRangePicker
                  from={from ?? ''}
                  to={to ?? ''}
                  onChange={({ from: nextFrom, to: nextTo }) => {
                    setValue('from', nextFrom, { shouldValidate: true, shouldDirty: true });
                    setValue('to', nextTo, { shouldValidate: true, shouldDirty: true });
                  }}
                  overlaps={overlaps.flatMap((range) => rangeDates(range.from, range.to))}
                />
              </PopoverContent>
            </Popover>
          </Field>

          <Field id="to" label="To" required error={errors.to?.message}>
            <Input
              id="to"
              type="date"
              min={from || todayIso()}
              icon={<CalendarDays />}
              aria-invalid={Boolean(errors.to)}
              aria-describedby={describedBy('to', errors.to?.message, 'The last day of the range')}
              {...register('to')}
            />
          </Field>
        </div>

        <p className="mt-2 flex flex-wrap items-center gap-2" aria-live="polite">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-small font-semibold',
              workingDays > 0 ? 'bg-approved-soft text-approved' : 'bg-surface-200 text-muted',
            )}
          >
            {workingDays > 0 ? `${workingDays} working ${workingDays === 1 ? 'day' : 'days'}` : 'No working days yet'}
          </span>
          <span className="text-small text-faint">Weekends are skipped</span>
        </p>

        {overlapping.length > 0 ? (
          <div role="alert" className="mt-2 flex items-start gap-2 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <b className="font-semibold">{overlapDays} day{overlapDays === 1 ? '' : 's'} overlap</b> your existing leave (
              {overlapping.map((range) => formatDayRange(range.from, range.to)).join(', ')}). Choose different dates to
              continue.
            </p>
          </div>
        ) : null}

        {isLeave && balance ? (
          <div className="mt-3">
            <LeaveBalance balance={balance} requestedDays={workingDays} />
          </div>
        ) : null}
        {!isLeave ? (
          <p className="mt-3 flex items-start gap-2 rounded-md bg-surface-100 px-3 py-2 text-small text-muted">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Work from home does not use leave balance.
          </p>
        ) : null}

        <div className="mt-3">
          <Field id="reason" label="Reason" required error={errors.reason?.message} hint={`${reason.length} / 250`}>
            <textarea
              id="reason"
              rows={3}
              className="min-h-16 w-full rounded-md border border-line bg-surface px-3 py-2 text-body text-ink shadow-e1 placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft"
              aria-invalid={Boolean(errors.reason)}
              aria-describedby={describedBy('reason', errors.reason?.message, `${reason.length} / 250`)}
              {...register('reason')}
            />
          </Field>
        </div>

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
        type={mode}
        requesterName={requesterName}
        steps={steps}
        hasManager={Boolean(managerName)}
        managerName={managerName}
        dates={{ from: from ?? '', to: to ?? '', workingDays }}
      />
    </div>
  );
}

const rangeDates = (from: string, to: string): string[] => {
  const dates: string[] = [];
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  for (let time = start.getTime(); time <= end.getTime(); time += 86_400_000) {
    const date = new Date(time);
    dates.push(
      `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`,
    );
  }
  return dates;
};
