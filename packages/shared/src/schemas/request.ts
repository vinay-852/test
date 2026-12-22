import { z } from 'zod';
import {
  LEAVE_CATEGORIES,
  MAX_REASON_LENGTH,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  type RequestType,
} from '../constants/requests.js';
import { APPROVER_ROLES } from '../constants/roles.js';
import { objectId, paginationQuery } from './common.js';

export const STEP_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SENT_BACK',
  'SKIPPED',
  'ESCALATED',
] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export const AUDIT_EVENT_TYPES = [
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'SENT_BACK',
  'RESUBMITTED',
  'WITHDRAWN',
  'CANCELLED',
  'ESCALATED',
  'DELEGATED',
  'SYSTEM',
] as const;
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date');
const reason = z
  .string()
  .trim()
  .min(3, 'Give a short reason (at least 3 characters)')
  .max(MAX_REASON_LENGTH, `Keep the reason under ${MAX_REASON_LENGTH} characters`);

const dateRange = { from: isoDate, to: isoDate };

/** The end date may equal the start date but never come before it. */
const orderedRange = 'The end date cannot be before the start date';

export const leaveSchema = z.object({
  type: z.literal('LEAVE'),
  category: z.enum(LEAVE_CATEGORIES),
  ...dateRange,
  reason,
});

export const wfhSchema = z.object({
  type: z.literal('WFH'),
  ...dateRange,
  reason,
});

export const expenseSchema = z.object({
  type: z.literal('EXPENSE'),
  category: z.string().trim().min(2, 'Choose or enter a category').max(40),
  amount: z.coerce
    .number()
    .positive('Amount must be greater than 0')
    .max(1_000_000, 'Amount looks too large'),
  expenseDate: isoDate,
  description: reason,
});

/** Discriminated members must be plain objects, so the date order check lives here. */
export const createRequestSchema = z
  .discriminatedUnion('type', [leaveSchema, wfhSchema, expenseSchema])
  .refine((v) => v.type === 'EXPENSE' || v.to >= v.from, { message: orderedRange, path: ['to'] });

export const requestPerson = z.object({ id: objectId, name: z.string() });

export const requestApprover = requestPerson.extend({ role: z.string() });

export const requestStep = z.object({
  index: z.number().int().min(1),
  role: z.enum(APPROVER_ROLES),
  approver: requestApprover.nullable(),
  status: z.enum(STEP_STATUSES),
  actedAt: z.string().datetime().nullable(),
  comment: z.string().nullable(),
  /** Name of the delegate who acted for the approver, when one did. */
  onBehalfOf: z.string().nullable(),
  /** Escalation timeout configured for this step, in hours. */
  timeoutHours: z.number().int().min(1),
  /** When the step escalates if nobody acts. */
  dueAt: z.string().datetime().nullable(),
});

export const requestDates = z.object({ from: isoDate, to: isoDate, workingDays: z.number().int().min(0) });

export const requestCurrentStep = z.object({
  index: z.number().int().min(1),
  total: z.number().int().min(1),
  approver: requestApprover.nullable(),
  dueAt: z.string().datetime().nullable(),
  timeoutHours: z.number().int().min(1),
});

export const requestDto = z.object({
  id: objectId,
  type: z.enum(REQUEST_TYPES),
  status: z.enum(REQUEST_STATUSES),
  requester: requestPerson,
  category: z.string().nullable(),
  dates: requestDates,
  amount: z.number().nullable(),
  reason: z.string(),
  currentStep: requestCurrentStep,
  steps: z.array(requestStep),
  balanceImpact: z.string(),
  raisedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  canWithdraw: z.boolean(),
  canCancel: z.boolean(),
  canEdit: z.boolean(),
});

export const auditEventDto = z.object({
  id: objectId,
  requestId: objectId,
  type: z.enum(AUDIT_EVENT_TYPES),
  actor: requestPerson.nullable(),
  message: z.string(),
  at: z.string().datetime(),
  onBehalfOf: z.string().nullable(),
});

export const requestDetailDto = requestDto.extend({ history: z.array(auditEventDto) });

export const leaveBalanceDto = z.object({
  year: z.number().int(),
  entitled: z.number(),
  used: z.number(),
  pending: z.number(),
  available: z.number(),
});

export const requestListQuery = paginationQuery.extend({
  status: z.enum(REQUEST_STATUSES).optional(),
  type: z.enum(REQUEST_TYPES).optional(),
  search: z.string().trim().max(120).optional(),
  sortBy: z.enum(['updatedAt', 'raisedAt', 'status']).default('raisedAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

export const requestListResponse = z.object({
  items: z.array(requestDto),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});

export const requestIdParams = z.object({ id: objectId });

export type LeaveInput = z.infer<typeof leaveSchema>;
export type WfhInput = z.infer<typeof wfhSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type RequestPerson = z.infer<typeof requestPerson>;
export type RequestApprover = z.infer<typeof requestApprover>;
export type RequestStepDto = z.infer<typeof requestStep>;
export type RequestDates = z.infer<typeof requestDates>;
export type RequestCurrentStep = z.infer<typeof requestCurrentStep>;
export type RequestDto = z.infer<typeof requestDto>;
export type RequestDetailDto = z.infer<typeof requestDetailDto>;
export type AuditEventDto = z.infer<typeof auditEventDto>;
export type LeaveBalanceDto = z.infer<typeof leaveBalanceDto>;
export type RequestListQuery = z.infer<typeof requestListQuery>;
export type RequestListResponse = z.infer<typeof requestListResponse>;

export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  LEAVE: 'Leave',
  WFH: 'Work from home',
  EXPENSE: 'Expense claim',
};
