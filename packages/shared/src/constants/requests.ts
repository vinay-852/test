export const REQUEST_TYPES = ['LEAVE', 'WFH', 'EXPENSE'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SENT_BACK',
  'WITHDRAWN',
  'CANCELLED',
  'ESCALATED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const LEAVE_CATEGORIES = ['CASUAL', 'ANNUAL', 'SICK', 'UNPAID'] as const;
export type LeaveCategory = (typeof LEAVE_CATEGORIES)[number];

export const ANNUAL_LEAVE_DAYS = 20;
export const EXPENSE_HR_THRESHOLD = 5000;
export const LEAVE_HR_THRESHOLD_DAYS = 3;
export const DEFAULT_TIMEOUT_HOURS = { manager: 48, hr: 24 } as const;
export const MAX_COMMENT_LENGTH = 300;
export const MAX_REASON_LENGTH = 250;
