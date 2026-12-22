import { DayPicker, type DateRange } from 'react-day-picker';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import 'react-day-picker/style.css';
import { parseDay } from '@/lib/format';
import { cn } from '@/lib/utils';

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  /** Dates already taken by approved leave, highlighted as unavailable. */
  overlaps?: string[];
  disabledBefore?: string;
}

/**
 * Range calendar used by the leave and WFH forms. Weekends are shown but the
 * server counts only working days; dates that clash with existing leave are
 * marked and listed again in the warning beneath the form.
 */
export function DateRangePicker({ from, to, onChange, overlaps = [], disabledBefore }: DateRangePickerProps) {
  const selected: DateRange | undefined = from
    ? { from: parseDay(from), to: to ? parseDay(to) : undefined }
    : undefined;

  const overlapDates = overlaps.map(parseDay);
  const today = new Date();
  const earliest = disabledBefore ? parseDay(disabledBefore) : today;

  return (
    <DayPicker
      mode="range"
      selected={selected}
      onSelect={(range) =>
        onChange({
          from: range?.from ? toIso(range.from) : '',
          to: range?.to ? toIso(range.to) : range?.from ? toIso(range.from) : '',
        })
      }
      numberOfMonths={1}
      showOutsideDays
      disabled={[{ before: earliest }, ...overlapDates]}
      modifiers={{ overlap: overlapDates }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />,
      }}
      className={cn(
        'text-body [--rdp-accent-color:var(--color-primary-500)] [--rdp-day-height:2.25rem] [--rdp-day-width:2.25rem]',
      )}
    />
  );
}

const toIso = (date: Date) => {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};
