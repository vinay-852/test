import { z } from 'zod';
import { REQUEST_TYPES } from '../constants/requests.js';
import { APPROVER_ROLES } from '../constants/roles.js';

/** Which measure a step's condition looks at. */
export const CONDITION_FIELDS = ['DAYS', 'AMOUNT'] as const;
export type ConditionField = (typeof CONDITION_FIELDS)[number];

export const CONDITION_OPERATORS = ['GT', 'GTE', 'LT'] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const MIN_WORKFLOW_STEPS = 1;
export const MAX_WORKFLOW_STEPS = 5;
export const MIN_TIMEOUT_HOURS = 1;
export const MAX_TIMEOUT_HOURS = 168;

export const CONDITION_FIELD_LABEL: Record<ConditionField, string> = {
  DAYS: 'Days',
  AMOUNT: 'Amount',
};

export const CONDITION_OPERATOR_LABEL: Record<ConditionOperator, string> = {
  GT: '>',
  GTE: '≥',
  LT: '<',
};

const timeoutHours = z
  .number()
  .int('Use whole hours')
  .min(MIN_TIMEOUT_HOURS, `Use at least ${MIN_TIMEOUT_HOURS} hour`)
  .max(MAX_TIMEOUT_HOURS, `Keep the timeout under ${MAX_TIMEOUT_HOURS} hours`);

/** A step runs only when the measure passes this test; `null` means always. */
export const workflowConditionSchema = z.object({
  field: z.enum(CONDITION_FIELDS),
  operator: z.enum(CONDITION_OPERATORS),
  value: z.number().finite().nonnegative('Use zero or more'),
});

export const workflowStepSchema = z.object({
  /** 1-based position in the chain; the server renumbers on save. */
  index: z.number().int().min(1),
  role: z.enum(APPROVER_ROLES),
  timeoutHours,
  condition: workflowConditionSchema.nullable(),
});

export const saveWorkflowSchema = z.object({
  name: z.string().trim().min(2, 'Give the workflow a name').max(60),
  active: z.boolean().default(true),
  steps: z
    .array(workflowStepSchema)
    .min(MIN_WORKFLOW_STEPS, 'Every workflow needs at least one step')
    .max(MAX_WORKFLOW_STEPS, `Keep it to ${MAX_WORKFLOW_STEPS} steps or fewer`),
});

export const workflowDto = z.object({
  type: z.enum(REQUEST_TYPES),
  name: z.string(),
  active: z.boolean(),
  steps: z.array(workflowStepSchema),
  /** Requests of this type still moving through the chain. */
  inProgress: z.number().int().nonnegative(),
  updatedAt: z.iso.datetime(),
});

export const workflowListResponse = z.object({ items: z.array(workflowDto) });

export const workflowTypeParams = z.object({ type: z.enum(REQUEST_TYPES) });

/** Sample request the builder sends to have its chain computed. */
export const pathPreviewSchema = z.object({
  type: z.enum(REQUEST_TYPES),
  workingDays: z.number().int().min(0).max(365).default(0),
  amount: z.number().min(0).max(10_000_000).default(0),
  /** The unsaved steps being edited; omit to preview the saved workflow. */
  steps: z.array(workflowStepSchema).max(MAX_WORKFLOW_STEPS).optional(),
});

export const pathPreviewStep = z.object({
  index: z.number().int().min(1),
  role: z.enum(APPROVER_ROLES),
  timeoutHours,
  /** True when the step's condition fails for the sample measure. */
  skipped: z.boolean(),
  /** Why it was skipped, e.g. "Skipped when days ≤ 3"; `null` when it runs. */
  reason: z.string().nullable(),
  condition: workflowConditionSchema.nullable(),
});

export const pathPreviewResponse = z.object({
  type: z.enum(REQUEST_TYPES),
  workingDays: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  steps: z.array(pathPreviewStep),
  /** Only the steps that would actually run, in order. */
  effective: z.array(pathPreviewStep),
});

export type WorkflowCondition = z.infer<typeof workflowConditionSchema>;
export type WorkflowStepDto = z.infer<typeof workflowStepSchema>;
export type SaveWorkflowInput = z.infer<typeof saveWorkflowSchema>;
export type WorkflowDto = z.infer<typeof workflowDto>;
export type WorkflowListResponse = z.infer<typeof workflowListResponse>;
export type PathPreviewInput = z.infer<typeof pathPreviewSchema>;
export type PathPreviewStep = z.infer<typeof pathPreviewStep>;
export type PathPreviewResponse = z.infer<typeof pathPreviewResponse>;

/**
 * "Skipped when days ≤ 3" — the label shown on the connector and in the
 * builder. Mirrored by the server so previews and requests agree.
 */
export function conditionLabel(condition: WorkflowCondition | null): string {
  if (!condition) return 'Always';
  const field = CONDITION_FIELD_LABEL[condition.field].toLowerCase();
  const value =
    condition.field === 'AMOUNT'
      ? `₹${condition.value.toLocaleString('en-IN')}`
      : `${condition.value}`;
  const operator = CONDITION_OPERATOR_LABEL[condition.operator];
  if (condition.operator === 'GT') return `Skipped when ${field} ≤ ${value}`;
  if (condition.operator === 'GTE') return `Skipped when ${field} < ${value}`;
  return `Skipped when ${field} ≥ ${value}`;
}

/** "If days > 3" — the short chip on a step card. */
export function conditionChip(condition: WorkflowCondition | null): string {
  if (!condition) return 'Always';
  const field = CONDITION_FIELD_LABEL[condition.field].toLowerCase();
  const value =
    condition.field === 'AMOUNT'
      ? `₹${condition.value.toLocaleString('en-IN')}`
      : `${condition.value}`;
  return `If ${field} ${CONDITION_OPERATOR_LABEL[condition.operator]} ${value}`;
}
