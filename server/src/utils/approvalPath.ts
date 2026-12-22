import {
  DEFAULT_TIMEOUT_HOURS,
  EXPENSE_HR_THRESHOLD,
  LEAVE_HR_THRESHOLD_DAYS,
  type RequestType,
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

/**
 * Builds the approval chain for a request type. Mirrors the rules the client
 * previews: the reporting manager always approves first; HR is appended only
 * for leave longer than the threshold or an expense above the amount limit.
 */
export function buildApprovalPath(
  type: RequestType,
  requester: RequesterContext,
  measure: { workingDays?: number; amount?: number } = {},
): PlannedStep[] {
  if (!requester.managerId) throw AppError.badRequest('No reporting manager yet');

  const steps: PlannedStep[] = [
    {
      index: 1,
      role: 'MANAGER',
      approverId: requester.managerId,
      timeoutHours: DEFAULT_TIMEOUT_HOURS.manager,
      addedBecause: null,
    },
  ];

  const needsHr =
    (type === 'LEAVE' && (measure.workingDays ?? 0) > LEAVE_HR_THRESHOLD_DAYS) ||
    (type === 'EXPENSE' && (measure.amount ?? 0) > EXPENSE_HR_THRESHOLD);

  if (needsHr) {
    steps.push({
      index: 2,
      role: 'HR',
      approverId: requester.hrId,
      timeoutHours: DEFAULT_TIMEOUT_HOURS.hr,
      addedBecause:
        type === 'LEAVE'
          ? `Added: days > ${LEAVE_HR_THRESHOLD_DAYS}`
          : `Added: amount > ₹${EXPENSE_HR_THRESHOLD.toLocaleString('en-IN')}`,
    });
  }

  return steps;
}

export const totalTimeoutHours = (steps: PlannedStep[]) =>
  steps.reduce((total, step) => total + step.timeoutHours, 0);
