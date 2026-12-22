import { ArrowDown, ArrowUp, GripVertical, HeartHandshake, Trash2, TriangleAlert, User } from 'lucide-react';
import { useId, useState } from 'react';
import {
  CONDITION_FIELDS,
  CONDITION_FIELD_LABEL,
  CONDITION_OPERATORS,
  CONDITION_OPERATOR_LABEL,
  MAX_TIMEOUT_HOURS,
  MIN_TIMEOUT_HOURS,
  conditionChip,
  conditionLabel,
  type WorkflowStepDto,
} from '@approveit/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, describedBy } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type TimeoutUnit = 'min' | 'hours';

/** A draft step may have no approver yet, so the picker can be left empty. */
export interface StepCardStep extends Omit<WorkflowStepDto, 'role'> {
  role: WorkflowStepDto['role'] | null;
}

export interface StepCardProps {
  step: StepCardStep;
  position: number;
  total: number;
  selected: boolean;
  /** The first step cannot be moved up; the last cannot be moved down. */
  onSelect: () => void;
  onChange: (patch: Partial<StepCardStep>) => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
  /** Shown under the header when the step is missing an approver. */
  error?: string;
}

const ROLE_LABEL: Record<WorkflowStepDto['role'], string> = {
  MANAGER: 'Reporting manager',
  HR: 'Role: HR',
};

const ROLE_TEXT = (role: WorkflowStepDto['role'] | null): string =>
  role ? ROLE_LABEL[role] : 'Choose an approver';

const TIMEOUT_UNIT: { value: TimeoutUnit; label: string }[] = [
  { value: 'min', label: 'min' },
  { value: 'hours', label: 'hours' },
];

/** Minutes are stored as whole hours; below an hour we round up to one. */
export const toTimeoutHours = (amount: number, unit: TimeoutUnit): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 1;
  const hours = unit === 'min' ? amount / 60 : amount;
  return Math.min(MAX_TIMEOUT_HOURS, Math.max(MIN_TIMEOUT_HOURS, Math.round(hours)));
};

export const fromTimeoutHours = (hours: number, unit: TimeoutUnit): number =>
  unit === 'min' ? Math.max(1, Math.round(hours * 60)) : hours;

/**
 * One step on the pipeline. Collapsed it shows the approver, the timeout chip
 * and the condition; selected it expands in place to edit them (FR-06, FR-07).
 * Reordering is by buttons so it works without drag and with a screen reader.
 */
export function StepCard({
  step,
  position,
  total,
  selected,
  onSelect,
  onChange,
  onMove,
  onDelete,
  error,
}: StepCardProps) {
  const baseId = useId();
  const roleId = `${baseId}-role`;
  const timeoutId = `${baseId}-timeout`;
  const conditionValueId = `${baseId}-condition-value`;

  const [unit, setUnit] = useState<TimeoutUnit>('hours');
  const condition = step.condition;
  const stepNumber = position + 1;

  const Icon = step.role === 'HR' ? HeartHandshake : User;

  return (
    <li className="relative">
      <div
        className={cn(
          'rounded-[14px] border bg-surface px-3 py-2.5 shadow-e1 transition-shadow',
          error ? 'border-rejected/60' : 'border-line',
          selected && 'ring-2 ring-primary-500/40',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <GripVertical aria-hidden="true" className="size-3.5 shrink-0 text-faint opacity-60" />
          <span className="text-[10px] font-bold tracking-[0.08em] text-faint uppercase">
            Step {stepNumber}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-[9px]',
              step.role === 'HR' ? 'bg-role-hr-soft text-role-hr' : 'bg-primary-50 text-primary-600',
            )}
          >
            <Icon className="size-3.5" />
          </span>

          <button
            type="button"
            onClick={onSelect}
            aria-expanded={selected}
            className="min-w-0 flex-1 text-left"
          >
            <span className="block truncate text-body font-semibold text-ink">
              {error ? 'No approver set' : ROLE_TEXT(step.role)}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="pending" className="text-[10px]">
              ◷ {step.timeoutHours} h
            </Badge>
            <Badge tone="neutral" className="text-[10px]">
              {condition ? conditionChip(condition) : 'Always'}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`Move step ${stepNumber} up`}
              disabled={position === 0}
              onClick={() => onMove(-1)}
            >
              <ArrowUp aria-hidden="true" className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`Move step ${stepNumber} down`}
              disabled={position === total - 1}
              onClick={() => onMove(1)}
            >
              <ArrowDown aria-hidden="true" className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-7 px-2 text-small"
              aria-expanded={selected}
              onClick={onSelect}
            >
              {selected ? 'Close' : 'Edit'}
            </Button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-1.5 flex items-center gap-1 text-small text-rejected">
            <TriangleAlert className="size-3.5" aria-hidden="true" />
            {error}
          </p>
        ) : null}

        {selected ? (
          <div className="mt-3 grid gap-3 border-t border-line-2 pt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={roleId} label="Approver" required>
                <div className="grid gap-1.5">
                  <Select
                    value={step.role ?? ''}
                    onValueChange={(value) => onChange({ role: value as WorkflowStepDto['role'] })}
                  >
                    <SelectTrigger id={roleId} aria-label={`Approver for step ${stepNumber}`}>
                      <SelectValue placeholder="Choose an approver">{ROLE_TEXT(step.role)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MANAGER">Reporting manager</SelectItem>
                      <SelectItem value="HR">Role: HR</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-7 justify-start px-1 text-small"
                    onClick={() => onChange({ role: null })}
                  >
                    Clear approver
                  </Button>
                </div>
              </Field>

              <Field
                id={timeoutId}
                label="Escalation timeout"
                required
                hint={`${MIN_TIMEOUT_HOURS}–${MAX_TIMEOUT_HOURS} hours`}
              >
                <div className="flex items-center gap-1.5">
                  <Input
                    id={timeoutId}
                    type="number"
                    min={unit === 'min' ? 1 : MIN_TIMEOUT_HOURS}
                    max={unit === 'min' ? MAX_TIMEOUT_HOURS * 60 : MAX_TIMEOUT_HOURS}
                    value={fromTimeoutHours(step.timeoutHours, unit)}
                    aria-describedby={describedBy(timeoutId, undefined, `${MIN_TIMEOUT_HOURS}–${MAX_TIMEOUT_HOURS} hours`)}
                    onChange={(event) =>
                      onChange({ timeoutHours: toTimeoutHours(Number(event.target.value), unit) })
                    }
                    className="flex-1"
                  />
                  <Segmented
                    label={`Timeout unit for step ${stepNumber}`}
                    size="sm"
                    options={TIMEOUT_UNIT}
                    value={unit}
                    onChange={(next) => {
                      if (next === unit) return;
                      const amount = fromTimeoutHours(step.timeoutHours, unit);
                      setUnit(next);
                      onChange({ timeoutHours: toTimeoutHours(amount, next) });
                    }}
                    className="w-32 shrink-0"
                  />
                </div>
              </Field>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-small font-semibold text-ink-2">Condition</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-7 px-2 text-small"
                  onClick={() =>
                    onChange({ condition: condition ? null : { field: 'DAYS', operator: 'GT', value: 3 } })
                  }
                >
                  {condition ? 'Remove condition' : 'Add condition'}
                </Button>
              </div>

              {condition ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={condition.field}
                    onValueChange={(value) =>
                      onChange({ condition: { ...condition, field: value as typeof condition.field } })
                    }
                  >
                    <SelectTrigger className="h-9 w-[104px]" aria-label={`Condition field for step ${stepNumber}`}>
                      <SelectValue>{CONDITION_FIELD_LABEL[condition.field]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_FIELDS.map((field) => (
                        <SelectItem key={field} value={field}>
                          {CONDITION_FIELD_LABEL[field]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={condition.operator}
                    onValueChange={(value) =>
                      onChange({ condition: { ...condition, operator: value as typeof condition.operator } })
                    }
                  >
                    <SelectTrigger className="h-9 w-[68px]" aria-label={`Condition operator for step ${stepNumber}`}>
                      <SelectValue>{CONDITION_OPERATOR_LABEL[condition.operator]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_OPERATORS.map((operator) => (
                        <SelectItem key={operator} value={operator}>
                          {CONDITION_OPERATOR_LABEL[operator]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Input
                    id={conditionValueId}
                    type="number"
                    min={0}
                    aria-label={`Condition value for step ${stepNumber}`}
                    value={condition.value}
                    onChange={(event) =>
                      onChange({ condition: { ...condition, value: Number(event.target.value) } })
                    }
                    className="h-9 w-[76px]"
                  />

                  <span className="text-small text-faint">{conditionLabel(condition)}</span>
                </div>
              ) : (
                <p className="text-small text-faint">Runs for every request. Add a condition to skip it.</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="danger" size="sm" onClick={onDelete}>
                <Trash2 aria-hidden="true" />
                Delete step
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={onSelect}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </li>
  );
}
