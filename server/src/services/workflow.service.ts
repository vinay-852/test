import {
  DEFAULT_TIMEOUT_HOURS,
  EXPENSE_HR_THRESHOLD,
  LEAVE_HR_THRESHOLD_DAYS,
  MAX_WORKFLOW_STEPS,
  REQUEST_TYPES,
  REQUEST_TYPE_LABEL,
  conditionLabel,
  type PathPreviewInput,
  type PathPreviewResponse,
  type PathPreviewStep,
  type RequestType,
  type SaveWorkflowInput,
  type WorkflowDto,
  type WorkflowListResponse,
  type WorkflowStepDto,
} from '@approveit/shared';
import { RequestModel } from '../models/request.model.js';
import { WorkflowModel, type WorkflowDocument } from '../models/workflow.model.js';
import { AppError } from '../utils/apiResponse.js';
import { conditionHolds } from '../utils/approvalPath.js';

/** Statuses that still count as "in progress" for the workflow list. */
const OPEN_STATUSES = ['PENDING', 'SENT_BACK'] as const;

/** The chain used until an Admin saves one: mirrors `buildApprovalPath`. */
export function defaultWorkflow(type: RequestType): WorkflowStepDto[] {
  const steps: WorkflowStepDto[] = [
    { index: 1, role: 'MANAGER', timeoutHours: DEFAULT_TIMEOUT_HOURS.manager, condition: null },
  ];
  if (type === 'LEAVE' || type === 'EXPENSE') {
    steps.push({
      index: 2,
      role: 'HR',
      timeoutHours: DEFAULT_TIMEOUT_HOURS.hr,
      condition: {
        field: type === 'LEAVE' ? 'DAYS' : 'AMOUNT',
        operator: 'GT',
        value: type === 'LEAVE' ? LEAVE_HR_THRESHOLD_DAYS : EXPENSE_HR_THRESHOLD,
      },
    });
  }
  return steps;
}

export function defaultWorkflowName(type: RequestType): string {
  return `${REQUEST_TYPE_LABEL[type]} approval`;
}

const sortSteps = (steps: WorkflowStepDto[]): WorkflowStepDto[] =>
  [...steps]
    .sort((a, b) => a.index - b.index)
    .map((step, position) => ({ ...step, index: position + 1 }));

/** Validates the step list beyond what zod can express. */
function assertValidSteps(steps: WorkflowStepDto[]): WorkflowStepDto[] {
  if (steps.length === 0) throw AppError.badRequest('Every workflow needs at least one step');
  if (steps.length > MAX_WORKFLOW_STEPS) {
    throw AppError.badRequest(`Keep it to ${MAX_WORKFLOW_STEPS} steps or fewer`);
  }

  const ordered = sortSteps(steps);
  ordered.forEach((step, position) => {
    if (step.role !== 'MANAGER' && step.role !== 'HR') {
      throw AppError.badRequest(`Step ${position + 1} needs an approver`, {
        [`steps.${position}.role`]: ['Every step needs an approver'],
      });
    }
    if (!Number.isFinite(step.timeoutHours) || step.timeoutHours < 1) {
      throw AppError.badRequest(`Step ${position + 1} needs an escalation timeout`, {
        [`steps.${position}.timeoutHours`]: ['Timeouts are required'],
      });
    }
    if (step.condition && !Number.isFinite(step.condition.value)) {
      throw AppError.badRequest(`Step ${position + 1} has an invalid condition`, {
        [`steps.${position}.condition.value`]: ['Enter a number'],
      });
    }
  });

  return ordered;
}

async function inProgressCount(type: RequestType): Promise<number> {
  return RequestModel.countDocuments({ type, status: { $in: OPEN_STATUSES } });
}

function toDto(doc: WorkflowDocument, inProgress: number): WorkflowDto {
  return {
    type: doc.type,
    name: doc.name,
    active: doc.active,
    steps: sortSteps(
      doc.steps.map((step) => ({
        index: step.index,
        role: step.role,
        timeoutHours: step.timeoutHours,
        condition: step.condition
          ? { field: step.condition.field, operator: step.condition.operator, value: step.condition.value }
          : null,
      })),
    ),
    inProgress,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/** A saved workflow, or `null` when the type still uses the default chain. */
async function findWorkflow(type: RequestType): Promise<WorkflowDocument | null> {
  return WorkflowModel.findOne({ type });
}

/** The saved workflow for a type, falling back to the default chain. */
async function getOrDefault(type: RequestType): Promise<WorkflowDto> {
  const doc = await findWorkflow(type);
  const inProgress = await inProgressCount(type);
  if (doc) return toDto(doc, inProgress);
  return {
    type,
    name: defaultWorkflowName(type),
    active: true,
    steps: defaultWorkflow(type),
    inProgress,
    updatedAt: new Date(0).toISOString(),
  };
}

/**
 * The steps the request planner should use, or `null` when the type has no
 * saved workflow (so the default rules apply).
 */
export async function workflowSourceFor(type: RequestType) {
  const doc = await findWorkflow(type);
  if (!doc || !doc.active || doc.steps.length === 0) return null;
  // Plain objects: the planner only needs these four fields, and spreading a
  // Mongoose subdocument would carry `_id` and internal state into it.
  return {
    steps: doc.steps.map((step) => ({
      index: step.index,
      role: step.role,
      timeoutHours: step.timeoutHours,
      condition: step.condition
        ? { field: step.condition.field, operator: step.condition.operator, value: step.condition.value }
        : null,
    })),
  };
}

export const WorkflowService = {
  async list(): Promise<WorkflowListResponse> {
    const [docs, counts] = await Promise.all([
      WorkflowModel.find({ type: { $in: [...REQUEST_TYPES] } }),
      Promise.all(REQUEST_TYPES.map((type) => inProgressCount(type))),
    ]);

    const byType = new Map(docs.map((doc) => [doc.type, doc]));
    return {
      items: REQUEST_TYPES.map((type, position) => {
        const doc = byType.get(type);
        const inProgress = counts[position] ?? 0;
        if (doc) return toDto(doc, inProgress);
        return {
          type,
          name: defaultWorkflowName(type),
          active: true,
          steps: defaultWorkflow(type),
          inProgress,
          updatedAt: new Date(0).toISOString(),
        };
      }),
    };
  },

  async get(type: RequestType): Promise<WorkflowDto> {
    return getOrDefault(type);
  },

  /**
   * Saves the workflow for a type. Changes apply to requests raised afterwards;
   * requests already in progress keep the chain they were raised with.
   */
  async save(type: RequestType, input: SaveWorkflowInput, actorId: string): Promise<WorkflowDto> {
    const steps = assertValidSteps(input.steps);

    const doc = await WorkflowModel.findOneAndUpdate(
      { type },
      {
        $set: {
          type,
          name: input.name.trim(),
          active: input.active,
          steps: steps.map((step) => ({
            index: step.index,
            role: step.role,
            timeoutHours: step.timeoutHours,
            condition: step.condition
              ? { field: step.condition.field, operator: step.condition.operator, value: step.condition.value }
              : null,
          })),
          updatedBy: actorId,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    );
    if (!doc) throw AppError.badRequest('Could not save the workflow');

    return toDto(doc, await inProgressCount(type));
  },

  /**
   * Runs the chain for a sample request. Steps whose condition fails are
   * flagged `skipped` with the reason, so the builder can show the same path
   * the server would build.
   */
  async preview(input: PathPreviewInput): Promise<PathPreviewResponse> {
    const saved = await getOrDefault(input.type);
    const steps = input.steps ? sortSteps(input.steps) : saved.steps;
    const measure = { workingDays: input.workingDays, amount: input.amount };

    const previewSteps: PathPreviewStep[] = steps.map((step, position) => {
      const skipped = !conditionHolds(step.condition, measure);
      return {
        index: position + 1,
        role: step.role,
        timeoutHours: step.timeoutHours,
        skipped,
        reason: step.condition ? conditionLabel(step.condition) : null,
        condition: step.condition,
      };
    });

    return {
      type: input.type,
      workingDays: input.workingDays,
      amount: input.amount,
      steps: previewSteps,
      effective: previewSteps.filter((step) => !step.skipped),
    };
  },
};
