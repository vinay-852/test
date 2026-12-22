import { Check, CornerUpLeft, X } from 'lucide-react';
import { useState } from 'react';
import { MAX_COMMENT_LENGTH, type DecisionAction } from '@approveit/shared';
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
import { cn } from '@/lib/utils';

const QUICK_FILL = ['Dates clash with release', 'Needs the bill', 'Check with HR'];

const COPY: Record<
  DecisionAction,
  { title: string; description: string; cta: string; placeholder: string }
> = {
  APPROVE: {
    title: 'Approve request',
    description: 'The request moves to the next step. A note is optional.',
    cta: 'Approve',
    placeholder: 'Add a note for the next approver…',
  },
  SEND_BACK: {
    title: 'Send back to requester',
    description: 'The requester can edit and resubmit. The chain restarts from Step 1.',
    cta: 'Send back',
    placeholder: 'Explain what needs to change…',
  },
  REJECT: {
    title: 'Reject request',
    description: 'This ends the request. The requester is notified with your comment.',
    cta: 'Reject',
    placeholder: 'Explain why this is rejected…',
  },
};

interface DecisionDialogsProps {
  /** Which dialog is open, or `null` when all are closed. */
  open: DecisionAction | null;
  /** e.g. "Chris Jones · Leave Dec 28 – Jan 2". */
  requestLabel: string;
  pending?: boolean;
  onOpenChange: (action: DecisionAction | null) => void;
  onSubmit: (input: { action: DecisionAction; comment?: string }) => void;
}

/**
 * One dialog per action. Reject and Send back require a comment: the submit
 * button stays enabled so pressing it explains the problem rather than doing
 * nothing at all.
 */
export function DecisionDialogs({
  open,
  requestLabel,
  pending = false,
  onOpenChange,
  onSubmit,
}: DecisionDialogsProps) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const required = open !== null && open !== 'APPROVE';
  const copy = open ? COPY[open] : COPY.APPROVE;

  const close = () => {
    setComment('');
    setError(null);
    onOpenChange(null);
  };

  const submit = () => {
    if (!open) return;
    const value = comment.trim();
    if (required && value.length === 0) {
      setError('A comment is required');
      return;
    }
    setError(null);
    onSubmit({ action: open, comment: value || undefined });
  };

  return (
    <Dialog open={open !== null} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full',
                open === 'APPROVE' && 'bg-approved-soft text-approved',
                open === 'SEND_BACK' && 'bg-sent-soft text-sent',
                open === 'REJECT' && 'bg-rejected-soft text-rejected',
              )}
            >
              {open === 'APPROVE' ? <Check className="size-4" /> : null}
              {open === 'SEND_BACK' ? <CornerUpLeft className="size-4" /> : null}
              {open === 'REJECT' ? <X className="size-4" /> : null}
            </span>
            <div>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>
                {requestLabel}. {copy.description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Field
          id="decision-comment"
          label={required ? 'Comment · required' : 'Optional comment'}
          required={required}
          error={error ?? undefined}
        >
          <textarea
            id="decision-comment"
            rows={3}
            maxLength={MAX_COMMENT_LENGTH}
            value={comment}
            placeholder={copy.placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy('decision-comment', error ?? undefined, 'decision-count')}
            onChange={(event) => {
              setComment(event.target.value);
              if (error && event.target.value.trim()) setError(null);
            }}
            className={cn(
              'w-full resize-none rounded-md border border-line bg-surface px-3 py-2 text-body text-ink shadow-e1',
              'placeholder:text-faint focus-visible:border-primary-400 focus-visible:ring-3 focus-visible:ring-primary-500/15 focus-visible:outline-none',
              'aria-[invalid=true]:border-rejected/60 aria-[invalid=true]:bg-rejected-soft',
            )}
          />
        </Field>

        <p id="decision-count" className="mt-1 text-right text-small text-faint">
          {comment.length} / {MAX_COMMENT_LENGTH}
        </p>

        {required ? (
          <div className="flex flex-wrap gap-1.5" aria-label="Quick fill">
            {QUICK_FILL.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setComment(chip);
                  setError(null);
                }}
                className={cn(
                  'rounded-full border border-line bg-surface-100 px-2.5 py-0.5 text-small font-semibold text-muted hover:bg-surface-200 hover:text-ink',
                  comment === chip && 'border-primary-300 bg-primary-50 text-primary-600',
                )}
              >
                {chip}
              </button>
            ))}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant={open === 'REJECT' ? 'danger' : open === 'APPROVE' ? 'primary' : 'secondary'}
            loading={pending}
            onClick={submit}
          >
            {copy.cta}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
