import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { CheckCircle2, Plane, Plus } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  APPROVER_ROLES,
  MAX_WORKFLOW_STEPS,
  REQUEST_TYPE_LABEL,
  workflowConditionSchema,
  type RequestType,
  type SaveWorkflowInput,
  type WorkflowDto,
  type WorkflowStepDto,
} from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ChecksPanel, checksFor, checksPass } from './ChecksPanel';
import { PathPreview } from './PathPreview';
import { StepCard } from './StepCard';
import { usePathPreview, useSaveWorkflow } from './hooks';

export type PreviewType = 'DAYS' | 'AMOUNT';

/** A draft step may have no approver yet; the shared schema refuses it on save. */
export type DraftStep = Omit<WorkflowStepDto, 'role'> & { role: WorkflowStepDto['role'] | null };

export interface WorkflowDraft extends Omit<SaveWorkflowInput, 'steps'> {
  steps: DraftStep[];
}

/** The shape the resolver hands back once every step has an approver. */
type ValidWorkflow = Omit<SaveWorkflowInput, 'steps'> & { steps: WorkflowStepDto[] };

/**
 * The draft schema: identical to the shared one except that an approver may be
 * missing while editing, and the error names the step and says what to fix.
 */
const draftSchema = z
  .object({
    name: z.string().trim().min(2, 'Give the workflow a name').max(60),
    active: z.boolean(),
    steps: z
      .array(
        z.object({
          index: z.number().int().min(1),
          role: z.enum(APPROVER_ROLES).nullable(),
          timeoutHours: z.number().int().min(1).max(168),
          condition: workflowConditionSchema.nullable(),
        }),
      )
      .min(1, 'Every workflow needs at least one step')
      .max(MAX_WORKFLOW_STEPS, `Keep it to ${MAX_WORKFLOW_STEPS} steps or fewer`),
  })
  .superRefine((value, ctx) => {
    const missing = value.steps.findIndex((step) => step.role === null);
    if (missing >= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['steps', missing, 'role'],
        message: `Step ${missing + 1} needs an approver. Every step needs an approver.`,
      });
    }
  });

const SAMPLE_OPTIONS: { value: PreviewType; label: string }[] = [
  { value: 'DAYS', label: 'Days' },
  { value: 'AMOUNT', label: 'Amount' },
];

const renumber = (steps: DraftStep[]): DraftStep[] =>
  steps.map((step, position) => ({ ...step, index: position + 1 }));

const roleWord = (role: DraftStep['role']) => (role === 'HR' ? 'HR' : 'Reporting manager');

export interface WorkflowBuilderProps {
  type: RequestType;
  workflow: WorkflowDto;
}

/**
 * The Admin workflow builder (FR-05..FR-07). A vertical pipeline from Raised to
 * Approved; the selected step expands in place. Reordering uses buttons so it
 * works without drag, and every move is announced to screen readers.
 */
export function WorkflowBuilder({ type, workflow }: WorkflowBuilderProps) {
  const typeLabel = REQUEST_TYPE_LABEL[type];
  const save = useSaveWorkflow(type);

  const form = useForm<WorkflowDraft, unknown, ValidWorkflow>({
    resolver: zodResolver(draftSchema) as Resolver<WorkflowDraft, unknown, ValidWorkflow>,
    defaultValues: { name: workflow.name, active: workflow.active, steps: workflow.steps },
    mode: 'onSubmit',
  });
  const { control, handleSubmit, reset, setValue, formState } = form;
  const steps = (useWatch({ control, name: 'steps' }) ?? []) as DraftStep[];

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [previewType, setPreviewType] = useState<PreviewType>(type === 'EXPENSE' ? 'AMOUNT' : 'DAYS');
  const [previewDays, setPreviewDays] = useState(type === 'EXPENSE' ? 0 : 4);
  const [previewAmount, setPreviewAmount] = useState(type === 'EXPENSE' ? 6000 : 0);
  const [announcement, setAnnouncement] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const nameId = useId();
  const daysId = useId();
  const amountId = useId();
  const listRef = useRef<HTMLOListElement>(null);

  // The saved workflow can change under us (a refetch after another tab saved).
  useEffect(() => {
    reset({ name: workflow.name, active: workflow.active, steps: workflow.steps });
  }, [reset, workflow]);

  const checks = useMemo(() => checksFor(steps), [steps]);
  const canSave = checksPass(checks) && steps.length <= MAX_WORKFLOW_STEPS;
  const unsaved = formState.isDirty;

  const previewInput = useMemo(
    () => ({
      type,
      workingDays: previewType === 'DAYS' ? previewDays : 0,
      amount: previewType === 'AMOUNT' ? previewAmount : 0,
      // The preview only needs the approver of each step; a draft may lack one.
      steps: steps
        .filter((step): step is DraftStep & { role: WorkflowStepDto['role'] } => step.role !== null)
        .map((step) => ({ ...step })),
    }),
    [type, previewType, previewDays, previewAmount, steps],
  );

  const preview = usePathPreview(previewInput, steps.length > 0);

  const update = (position: number, patch: Partial<DraftStep>) => {
    const next = steps.map((step, index) => (index === position ? { ...step, ...patch } : step));
    setValue('steps', renumber(next), { shouldDirty: true, shouldValidate: false });
  };

  const move = (position: number, direction: -1 | 1) => {
    const target = position + direction;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const moved = next[position]!;
    next[position] = next[target]!;
    next[target] = moved;
    setValue('steps', renumber(next), { shouldDirty: true });
    setSelectedIndex(target);
    setAnnouncement(`Step ${target + 1} of ${next.length}: ${roleWord(moved.role)}`);
    // Keep focus with the step the reader just moved.
    requestAnimationFrame(() => {
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-step-move] button');
      buttons?.[target]?.focus();
    });
  };

  const remove = (position: number) => {
    const next = steps.filter((_, index) => index !== position);
    setValue('steps', renumber(next), { shouldDirty: true });
    setSelectedIndex(null);
    setAnnouncement(
      `Step ${position + 1} deleted. ${next.length} step${next.length === 1 ? '' : 's'} left.`,
    );
  };

  const add = () => {
    if (steps.length >= MAX_WORKFLOW_STEPS) return;
    const next = renumber([
      ...steps,
      { index: steps.length + 1, role: 'MANAGER', timeoutHours: 48, condition: null },
    ]);
    setValue('steps', next, { shouldDirty: true });
    setSelectedIndex(next.length - 1);
    setAnnouncement(`Step ${next.length} of ${next.length} added`);
  };

  const discard = () => {
    reset({ name: workflow.name, active: workflow.active, steps: workflow.steps });
    setSelectedIndex(null);
    setSavedAt(null);
    setAnnouncement('Changes discarded');
  };

  const onSave = handleSubmit((values) => {
    // The resolver has already refused a step without an approver.
    const saved = renumber(values.steps) as WorkflowStepDto[];
    save.mutate(
      { ...values, steps: saved },
      {
        onSuccess: () => {
          reset({ name: values.name, active: values.active, steps: saved });
          setSavedAt(new Date().toISOString());
        },
      },
    );
  });

  return (
    <>
      <PageHeader
        breadcrumb={`Workflows › ${workflow.name}`}
        title={workflow.name}
        description={`Changes apply to ${typeLabel.toLowerCase()} requests raised afterwards. Requests already in progress keep their chain.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {unsaved ? (
              <Badge tone="pending" dot>
                Unsaved changes
              </Badge>
            ) : null}
            <Button type="button" variant="ghost" className="min-h-11" onClick={discard} disabled={!unsaved}>
              Discard
            </Button>
            <Button
              type="button"
              variant="primary"
              className="min-h-11"
              loading={save.isPending}
              onClick={() => void onSave()}
            >
              <CheckCircle2 aria-hidden="true" />
              Save workflow
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="primary">{typeLabel}</Badge>
        <Badge tone={workflow.active ? 'approved' : 'neutral'}>
          {workflow.active ? 'Active' : 'Inactive'}
        </Badge>
        <span className="text-small text-faint">
          {workflow.inProgress} in progress · edited{' '}
          {workflow.updatedAt.startsWith('1970')
            ? 'never'
            : new Date(workflow.updatedAt).toLocaleDateString()}
        </span>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="bg-surface-50 p-4 sm:p-6">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void onSave();
            }}
            noValidate
          >
            <Field id={nameId} label="Workflow name" required error={formState.errors.name?.message}>
              <Controller
                control={control}
                name="name"
                render={({ field }) => (
                  <Input
                    id={nameId}
                    {...field}
                    aria-invalid={Boolean(formState.errors.name)}
                    aria-describedby={formState.errors.name ? `${nameId}-error` : undefined}
                    className="max-w-[240px] font-semibold"
                  />
                )}
              />
            </Field>

            <ol className="mt-4" ref={listRef}>
              <li>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-approved-soft px-4 py-1.5 text-small font-semibold text-approved">
                  <Plane className="size-3.5" aria-hidden="true" />
                  Raised
                </span>
              </li>
              <li aria-hidden="true" className="ml-4 h-5 border-l-2 border-line" />

              {steps.map((step, position) => (
                <li key={position} data-step-move>
                  <StepCard
                    step={step}
                    position={position}
                    total={steps.length}
                    selected={selectedIndex === position}
                    onSelect={() => setSelectedIndex(selectedIndex === position ? null : position)}
                    onChange={(patch) => update(position, patch)}
                    onMove={(direction) => move(position, direction)}
                    onDelete={() => remove(position)}
                    error={
                      step.role === null
                        ? `Step ${position + 1} needs an approver. Every step needs an approver.`
                        : undefined
                    }
                  />
                  <div aria-hidden="true" className="ml-4 flex items-center gap-2 py-1.5">
                    <span className="h-4 border-l-2 border-dashed border-line" />
                    {step.condition ? (
                      <span className="rounded-full bg-escalated-soft px-2 py-0.5 text-label font-semibold text-escalated">
                        + Skipped when the condition fails
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}

              <li>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="ml-4 min-h-9"
                  onClick={add}
                  disabled={steps.length >= MAX_WORKFLOW_STEPS}
                >
                  <Plus aria-hidden="true" />
                  Add step
                </Button>
              </li>
              <li aria-hidden="true" className="my-1.5 ml-4 h-5 border-l-2 border-line" />
              <li>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-approved-soft px-4 py-1.5 text-small font-semibold text-approved">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Approved
                </span>
              </li>
            </ol>

            {formState.errors.steps?.message ? (
              <p role="alert" className="mt-3 text-small text-rejected">
                {formState.errors.steps.message}
              </p>
            ) : null}
            {!canSave ? (
              <p role="alert" className="mt-3 text-small font-semibold text-rejected">
                Every step needs an approver
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <Button type="submit" variant="primary" size="sm" disabled={!canSave} loading={save.isPending}>
                Save workflow
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!unsaved}
                onClick={() => {
                  discard();
                  window.history.back();
                }}
              >
                Leave without saving
              </Button>
            </div>
          </form>
        </Card>

        <div className="grid content-start gap-3">
          <Card className="p-3">
            <h2 className="mb-2 text-title font-semibold text-ink">Preview with</h2>
            <Segmented
              label="Preview with"
              size="sm"
              options={SAMPLE_OPTIONS}
              value={previewType}
              onChange={(value) => setPreviewType(value)}
            />
            <div className="mt-2">
              {previewType === 'DAYS' ? (
                <Field id={daysId} label="Sample days">
                  <Input
                    id={daysId}
                    type="number"
                    min={0}
                    max={365}
                    value={previewDays}
                    onChange={(event) => setPreviewDays(Math.max(0, Number(event.target.value)))}
                  />
                </Field>
              ) : (
                <Field id={amountId} label="Sample amount">
                  <Input
                    id={amountId}
                    type="number"
                    min={0}
                    value={previewAmount}
                    onChange={(event) => setPreviewAmount(Math.max(0, Number(event.target.value)))}
                  />
                </Field>
              )}
            </div>
          </Card>

          <div className={cn(preview.isFetching && 'opacity-70 transition-opacity')}>
            {preview.data ? (
              <PathPreview
                type={type}
                workingDays={preview.data.workingDays}
                amount={preview.data.amount}
                steps={preview.data.steps}
                className="max-w-none"
              />
            ) : preview.isPending ? (
              <Card>
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-2 h-3 w-full" />
                <Skeleton className="mt-2 h-3 w-2/3" />
              </Card>
            ) : (
              <PathPreview
                type={type}
                workingDays={previewDays}
                amount={previewAmount}
                steps={steps.flatMap((step, position) =>
                  step.role
                    ? [{
                        index: position + 1,
                        role: step.role,
                        timeoutHours: step.timeoutHours,
                        skipped: false,
                        reason: null,
                        condition: step.condition,
                      }]
                    : [],
                )}
                className="max-w-none"
              />
            )}
          </div>

          <ChecksPanel steps={steps} />

          {savedAt ? (
            <p className="text-small text-approved" role="status">
              Saved — new requests use this chain.
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
