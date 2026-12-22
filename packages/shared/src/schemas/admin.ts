import { z } from 'zod';
import { MAX_REASON_LENGTH, REQUEST_STATUSES, REQUEST_TYPES } from '../constants/requests.js';
import { ROLES } from '../constants/roles.js';
import { decisionSchema } from './approval.js';
import { objectId, paginationQuery } from './common.js';
import { requestDto } from './request.js';

/** A user row in the Admin user table. */
export const userListItemDto = z.object({
  id: objectId,
  name: z.string(),
  email: z.string(),
  role: z.enum(ROLES),
  managerId: objectId.nullable(),
  managerName: z.string().nullable(),
  /** The year's leave entitlement; `null` before a balance row exists. */
  leaveEntitled: z.number().nullable(),
  leaveUsed: z.number().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});

export const userListQuery = paginationQuery.extend({
  search: z.string().trim().max(120).optional(),
  role: z.enum(ROLES).optional(),
});

export const userListResponse = z.object({
  items: z.array(userListItemDto),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

/**
 * Role, reporting manager and leave entitlement. `managerId: null` clears the
 * reporting line; the server refuses self-reporting and loops.
 */
export const updateUserSchema = z.object({
  role: z.enum(ROLES),
  managerId: objectId.nullable(),
  leaveEntitled: z.number().min(0, 'Use zero or more').max(365, 'Keep it under 365 days'),
});

export const userIdParams = z.object({ id: objectId });

/** A node in the reporting hierarchy, flattened with its depth. */
export const reportingNodeDto = z.object({
  id: objectId,
  name: z.string(),
  role: z.enum(ROLES),
  managerId: objectId.nullable(),
  depth: z.number().int().nonnegative(),
  /** Choosing this person for `userId` would create a reporting loop. */
  wouldLoop: z.boolean(),
  /** Only Manager or HR may be a reporting manager. */
  canManage: z.boolean(),
  isSelf: z.boolean(),
});

export const reportingTreeResponse = z.object({
  /** The user whose picker this is; `null` when the whole org is requested. */
  userId: objectId.nullable(),
  items: z.array(reportingNodeDto),
});

export const MANAGER_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ManagerRequestStatus = (typeof MANAGER_REQUEST_STATUSES)[number];

export const managerRequestDto = z.object({
  id: objectId,
  employee: z.object({ id: objectId, name: z.string(), role: z.enum(ROLES) }),
  currentManager: z.object({ id: objectId, name: z.string() }).nullable(),
  requestedManager: z.object({ id: objectId, name: z.string() }),
  reason: z.string(),
  status: z.enum(MANAGER_REQUEST_STATUSES),
  decidedBy: z.object({ id: objectId, name: z.string() }).nullable(),
  decidedAt: z.string().datetime().nullable(),
  /** The Admin's comment when rejecting. */
  decisionComment: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const managerRequestQuery = paginationQuery.extend({
  status: z.enum(MANAGER_REQUEST_STATUSES).optional(),
});

export const managerRequestListResponse = z.object({
  items: z.array(managerRequestDto),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  counts: z.object({
    pending: z.number().int().nonnegative(),
    decided: z.number().int().nonnegative(),
  }),
});

export const createManagerRequestSchema = z.object({
  requestedManagerId: objectId,
  reason: z
    .string()
    .trim()
    .min(3, 'Give a short reason (at least 3 characters)')
    .max(MAX_REASON_LENGTH, `Keep the reason under ${MAX_REASON_LENGTH} characters`),
});

/** Approving needs no comment; rejecting reuses the decision rule. */
export const decideManagerRequestSchema = decisionSchema.refine(
  (value) => value.action !== 'SEND_BACK',
  { message: 'A manager request can only be approved or rejected', path: ['action'] },
);

export const managerRequestIdParams = z.object({ id: objectId });

/**
 * `GET /requests/all` — every request, for HR and Admin. Filters combine
 * freely and page with the usual pagination query.
 */
export const allRequestsQuery = paginationQuery.extend({
  type: z.enum(REQUEST_TYPES).optional(),
  status: z.enum(REQUEST_STATUSES).optional(),
  requesterId: objectId.optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
  search: z.string().trim().max(120).optional(),
});

export const allRequestsResponse = z.object({
  items: z.array(requestDto),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export type UserListItemDto = z.infer<typeof userListItemDto>;
export type UserListQuery = z.infer<typeof userListQuery>;
export type UserListResponse = z.infer<typeof userListResponse>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ReportingNodeDto = z.infer<typeof reportingNodeDto>;
export type ReportingTreeResponse = z.infer<typeof reportingTreeResponse>;
export type ManagerRequestDto = z.infer<typeof managerRequestDto>;
export type ManagerRequestQuery = z.infer<typeof managerRequestQuery>;
export type ManagerRequestListResponse = z.infer<typeof managerRequestListResponse>;
export type CreateManagerRequestInput = z.infer<typeof createManagerRequestSchema>;
export type DecideManagerRequestInput = z.infer<typeof decideManagerRequestSchema>;
export type AllRequestsQuery = z.infer<typeof allRequestsQuery>;
export type AllRequestsResponse = z.infer<typeof allRequestsResponse>;
