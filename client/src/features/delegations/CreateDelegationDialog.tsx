import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, CircleAlert, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import {
  createDelegationSchema,
  type CreateDelegationInput,
  type DelegationCandidate,
  type DelegationConflictDetails,
} from '@approveit/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, describedBy } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { delegationWindow } from './format';

type FormValues = z.infer<typeof createDelegationSchema>;

export interface CreateDelegationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Managers and HR the caller may hand their approvals to. */
  candidates: DelegationCandidate[];
  candidatesLoading?: boolean;
  submitting?: boolean;
  /** Set from a 409 so the rule violation is explained inside the dialog. */
  conflict?: DelegationConflictDetails | null;
  /** Any other server refusal, shown in the same place. */
  serverError?: string | null;
  onSubmit: (values: CreateDelegationInput) => void;
  /** Clears the server error as soon as the user edits the delegate or dates. */
  onDismissConflict?: () => void;
}

/** Turns any create failure into the inline message the design calls for. */
export function inlineErrorFor(error: unknown): string | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status === 409) return error.message;
  if (error.status === 400) {
    const field = error.fieldErrors();
    return field.toUserId ?? field.to ?? field.from ?? error.message;
  }
  return error.message;
}

/** The exact wording from the spec, built from the 409 details. */
export function circularMessage(conflict: DelegationConflictDetails): string {
  const person = conflict.personName ?? 'This person';
  const window =
    conflict.existingFrom && conflict.existingTo
      ? ` from ${delegationWindow(conflict.existingFrom, conflict.existingTo)}`
      : '';
  return `Circular delegation. ${person} already delegates to you${window}. Choose another delegate or dates.`;
}

/**
 * The "New delegation" dialog: pick who acts for you and for how long. A
 * circular delegation is explained in place, naming the person and dates.
 */
export function CreateDelegationDialog({
  open,
  onOpenChange,
  candidates,
  candidatesLoading = false,
  submitting = false,
  conflict = null,
  serverError: externalError = null,
  onSubmit,
  onDismissConflict,
}: CreateDelegationDialogProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(createDelegationSchema),
    defaultValues: { toUserId: '', from: todayIso(), to: todayIso() },
  });
  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = form;

  const from = watch('from');
  const to = watch('to');
  const toUserId = watch('toUserId');
  const chosen = candidates.find((candidate) => candidate.id === toUserId);

  // Reopening starts a fresh form so an old error cannot linger.
  useEffect(() => {
    if (open) {
      reset({ toUserId: '', from: todayIso(), to: todayIso() });
      setLocalError(null);
    }
  }, [open, reset]);

  // The page owns the server message; the dialog only renders it in place.
  const serverError = externalError ?? (conflict ? circularMessage(conflict) : null) ?? localError;

  const clearServerError = () => {
    if (localError) setLocalError(null);
    onDismissConflict?.();
  };

  const submit = handleSubmit((values) => {
    setLocalError(null);
    onSubmit(values);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="new-delegation-description">
        <DialogHeader>
          <DialogTitle>New delegation</DialogTitle>
          <DialogDescription id="new-delegation-description">
            Choose who acts for you and for how long.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="grid gap-3">
          <Field
            id="delegate"
            label="Delegate"
            required
            error={errors.toUserId?.message}
            hint="Managers and HR only"
          >
            {candidatesLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <Controller
                control={control}
                name="toUserId"
                render={({ field }) => (
                  <Select
                    value={(field.value as string) || undefined}
                    onValueChange={(value) => {
                      field.onChange(value);
                      clearServerError();
                    }}
                  >
                    <SelectTrigger
                      id="delegate"
                      aria-label="Delegate"
                      aria-invalid={Boolean(errors.toUserId)}
                      aria-describedby={describedBy(
                        'delegate',
                        errors.toUserId?.message,
                        'Managers and HR only',
                      )}
                    >
                      <SelectValue placeholder="Choose a person" />
                    </SelectTrigger>
                    <SelectContent>
                      {candidates.length === 0 ? (
                        <p className="px-2.5 py-2 text-small text-faint">
                          No other Manager or HR user is available yet.
                        </p>
                      ) : (
                        candidates.map((candidate) => (
                          <SelectItem key={candidate.id} value={candidate.id}>
                            {candidate.name} · {candidate.role === 'HR' ? 'HR' : 'Manager'}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="from" label="From" required error={errors.from?.message}>
              <Input
                id="from"
                type="date"
                aria-invalid={Boolean(errors.from)}
                aria-describedby={describedBy('from', errors.from?.message)}
                {...register('from', { onChange: clearServerError })}
              />
            </Field>
            <Field id="to" label="To" required error={errors.to?.message}>
              <Input
                id="to"
                type="date"
                min={from || todayIso()}
                aria-invalid={Boolean(errors.to)}
                aria-describedby={describedBy('to', errors.to?.message, 'The last day of the window')}
                {...register('to', { onChange: clearServerError })}
              />
            </Field>
          </div>

          {from && to && to >= from ? (
            <p className="flex items-center gap-1.5 text-small text-muted" aria-live="polite">
              <CalendarDays className="size-3.5 text-faint" aria-hidden="true" />
              {delegationWindow(from, to)}
              {chosen ? (
                <Badge tone="primary" className="ml-1">
                  {chosen.name} acts for you
                </Badge>
              ) : null}
            </p>
          ) : null}

          {serverError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{serverError}</p>
            </div>
          ) : (
            <p className="flex items-start gap-2 rounded-md bg-surface-100 px-3 py-2 text-small text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              The delegate sees your pending items only inside this window. Circular delegations are
              blocked.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="min-h-11" loading={submitting}>
              Create delegation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
