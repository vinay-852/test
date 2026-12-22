import {
  DEFAULT_TIMEOUT_HOURS,
  EXPENSE_HR_THRESHOLD,
  LEAVE_HR_THRESHOLD_DAYS,
  conditionLabel,
  type RequestType,
  type WorkflowCondition,
} from '@approveit/shared';
import type { ApproverRole } from '../models/request.model.js';
import { AppError } from './apiResponse.js';

export interface RequesterContext {
  managerId: string | null;
  hrId: string | null;
}

export interface PlannedStep {
  index: number;
  role: ApproverRole;
  approverId: string | null;
  timeoutHours: number;
  /** Human explanation shown in the path preview when a conditional step is added. */
  addedBecause: string | null;
}

/** The shape of a step the planner needs, from a persisted Workflow document. */
export interface WorkflowStepSource {
  index: number;
  role: ApproverRole;
  timeoutHours: number;
  condition: WorkflowCondition | null;
}

export interface WorkflowSource {
  steps: WorkflowStepSource[];
}

/** Measures a request exposes to workflow conditions. */
export interface PathMeasure {
  workingDays?: number;
  amount?: number;
}

const measureValue = (condition: WorkflowCondition, measure: PathMeasure): number =>
  condition.field === 'DAYS' ? (measure.workingDays ?? 0) : (measure.amount ?? 0);

/**
 * Whether a step's condition lets it run for this request. A step with no
 * condition always runs; a step whose measure is missing counts as zero, so
 * "amount > 5000" never fires for a leave request.
 */
export function conditionHolds(condition: WorkflowCondition | null, measure: PathMeasure): boolean {
  if (!condition) return true;
  const value = measureValue(condition, measure);
  switch (condition.operator) {
    case 'GT':
      return value > condition.value;
    case 'GTE':
      return value >= condition.value;
    case 'LT':
      return value < condition.value;
  }
}

/**
 * The default chain, used when no workflow has been saved for the type: the
 * reporting manager always approves first; HR is appended only for leave
 * longer than the threshold or an expense above the amount limit.
 */
function defaultSteps(type: RequestType, measure: PathMeasure): WorkflowStepSource[] {
  const steps: WorkflowStepSource[] = [
    { index: 1, role: 'MANAGER', timeoutHours: DEFAULT_TIMEOUT_HOURS.manager, condition: null },
  ];

  const needsHr =
    (type === 'LEAVE' && (measure.workingDays ?? 0) > LEAVE_HR_THRESHOLD_DAYS) ||
    (type === 'EXPENSE' && (measure.amount ?? 0) > EXPENSE_HR_THRESHOLD);

  if (needsHr) {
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

/** HR resolves to the signed-in HR approver; a manager step to the requester's manager. */
function approverFor(role: ApproverRole, requester: RequesterContext): string | null {
  return role === 'HR' ? requester.hrId : requester.managerId;
}

function planFrom(
  steps: WorkflowStepSource[],
  requester: RequesterContext,
  measure: PathMeasure,
): PlannedStep[] {
  return steps.map((step) => ({
    index: step.index,
    role: step.role,
    approverId: approverFor(step.role, requester),
    timeoutHours: step.timeoutHours,
    addedBecause: step.condition ? conditionLabel(step.condition) : null,
  }));
}

/**
 * Builds the approval chain for a request type. When an Admin has saved a
 * workflow for the type it is used as-is (steps whose condition fails are
 * dropped); otherwise the default rules apply, exactly as the client previews.
 */
export function buildApprovalPath(
  type: RequestType,
  requester: RequesterContext,
  measure: PathMeasure = {},
  workflow?: WorkflowSource | null,
): PlannedStep[] {
  if (!requester.managerId) throw AppError.badRequest('No reporting manager yet');

  const configured = workflow?.steps?.length
    ? [...workflow.steps].sort((a, b) => a.index - b.index)
    : defaultSteps(type, measure);

  const running = configured.filter((step) => conditionHolds(step.condition, measure));
  const steps = (running.length > 0 ? running : configured.slice(0, 1)).map((step, position) => ({
    ...step,
    index: position + 1,
  }));

  return planFrom(steps, requester, measure);
}

export const totalTimeoutHours = (steps: PlannedStep[]) =>
  steps.reduce((total, step) => total + step.timeoutHours, 0);
