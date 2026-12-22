import {
  DEFAULT_TIMEOUT_HOURS,
  EXPENSE_HR_THRESHOLD,
  LEAVE_HR_THRESHOLD_DAYS,
  type RequestType,
} from '@approveit/shared';
import { formatMoney } from './format';

export interface PathStep {
  index: number;
  role: 'MANAGER' | 'HR';
  timeoutHours: number;
  /** Why the step was added, e.g. "Added: days > 3". */
  addedBecause: string | null;
}

export interface PathInput {
  type: RequestType;
  workingDays?: number;
  amount?: number;
  hasManager: boolean;
  managerName?: string | null;
}

/**
 * Client mirror of `server/src/utils/approvalPath.ts` so the preview matches the
 * chain the server will actually build. Keep the two in step.
 */
export function previewApprovalPath({ type, workingDays = 0, amount = 0, hasManager }: PathInput): PathStep[] {
  if (!hasManager) return [];

  const steps: PathStep[] = [
    { index: 1, role: 'MANAGER', timeoutHours: DEFAULT_TIMEOUT_HOURS.manager, addedBecause: null },
  ];

  const needsHr =
    (type === 'LEAVE' && workingDays > LEAVE_HR_THRESHOLD_DAYS) ||
    (type === 'EXPENSE' && amount > EXPENSE_HR_THRESHOLD);

  if (needsHr) {
    steps.push({
      index: 2,
      role: 'HR',
      timeoutHours: DEFAULT_TIMEOUT_HOURS.hr,
      addedBecause:
        type === 'LEAVE'
          ? `Added: days > ${LEAVE_HR_THRESHOLD_DAYS}`
          : `Added: amount > ${formatMoney(EXPENSE_HR_THRESHOLD)}`,
    });
  }

  return steps;
}
