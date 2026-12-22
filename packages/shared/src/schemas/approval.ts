import { z } from 'zod';
import { MAX_COMMENT_LENGTH, REQUEST_STATUSES, REQUEST_TYPES } from '../constants/requests.js';
import { objectId, paginationQuery } from './common.js';
import { auditEventDto, requestDto } from './request.js';

export const DECISION_ACTIONS = ['APPROVE', 'REJECT', 'SEND_BACK'] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

export const INBOX_TABS = ['waiting', 'delegated', 'decided'] as const;
export type InboxTab = (typeof INBOX_TABS)[number];

export const INBOX_SORTS = ['longest', 'newest'] as const;
export type InboxSort = (typeof INBOX_SORTS)[number];

export const NOTIFICATION_TYPES = ['REQUEST', 'DECISION', 'DELEGATION', 'SYSTEM'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * A decision is an optimistic write: `version` is the counter the approver saw
 * when the page loaded. A stale version is refused with 409 + details.
 */
export const decisionSchema = z
  .object({
    action: z.enum(DECISION_ACTIONS),
    comment: z.string().trim().max(MAX_COMMENT_LENGTH).optional(),
    version: z.number().int().nonnegative(),
  })
  .superRefine((value, ctx) => {
    if (value.action !== 'APPROVE' && !value.comment) {
      ctx.addIssue({ code: 'custom', path: ['comment'], message: 'A comment is required' });
    }
  });

export const inboxQuery = paginationQuery.extend({
  tab: z.enum(INBOX_TABS).default('waiting'),
  type: z.enum(REQUEST_TYPES).optional(),
  search: z.string().trim().max(80).optional(),
  sort: z.enum(INBOX_SORTS).default('longest'),
});

export const auditQuery = paginationQuery.extend({
  requestId: z.string().trim().max(64).optional(),
  actorId: z.string().trim().max(64).optional(),
  action: z.string().trim().max(32).optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
  search: z.string().trim().max(80).optional(),
});

/** What a 409 on a decision carries so the client can explain the change. */
export const conflictDetails = z.object({
  currentStepIndex: z.number().int().nonnegative(),
  status: z.enum(REQUEST_STATUSES),
  actedBy: z.string().nullable(),
  actedAt: z.string().datetime().nullable(),
});

export const requesterContext = z.object({
  availableLeaveDays: z.number(),
  approvedThisYear: z.number().int().nonnegative(),
  rejectedThisYear: z.number().int().nonnegative(),
  teamLeaveConflicts: z.array(
    z.object({ name: z.string(), from: z.string(), to: z.string() }),
  ),
});

export const inboxCounts = z.object({
  waiting: z.number().int().nonnegative(),
  delegated: z.number().int().nonnegative(),
  decided: z.number().int().nonnegative(),
  over24h: z.number().int().nonnegative(),
});

export const inboxItem = requestDto.extend({
  /** The step this viewer is being asked to act on. */
  stepIndex: z.number().int().nonnegative(),
  /** Set when the caller acts through a delegation. */
  onBehalfOf: z.object({ id: objectId, name: z.string() }).nullable(),
  dueAt: z.string().datetime().nullable(),
  timeoutHours: z.number().int().positive(),
  /** Optimistic-concurrency counter; echo it back with the decision. */
  version: z.number().int().nonnegative(),
});

export const inboxResponse = z.object({
  items: z.array(inboxItem),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  counts: inboxCounts,
});

export const approverViewResponse = z.object({
  request: requestDto,
  context: requesterContext,
  dueAt: z.string().datetime().nullable(),
  timeoutHours: z.number().int().positive(),
  onBehalfOf: z.object({ id: objectId, name: z.string() }).nullable(),
  /** Optimistic-concurrency counter; echo it back with the decision. */
  version: z.number().int().nonnegative(),
});

export const auditListResponse = z.object({
  items: z.array(auditEventDto),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export const auditTimelineResponse = z.object({
  requestId: objectId,
  items: z.array(auditEventDto),
});

export const notificationDto = z.object({
  id: objectId,
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  body: z.string(),
  requestId: objectId.nullable(),
  read: z.boolean(),
  createdAt: z.string().datetime(),
});

export const notificationListResponse = z.object({
  items: z.array(notificationDto),
  unreadCount: z.number().int().nonnegative(),
});

export type DecisionInput = z.infer<typeof decisionSchema>;
export type InboxQuery = z.infer<typeof inboxQuery>;
export type AuditQuery = z.infer<typeof auditQuery>;
export type RequesterContextDto = z.infer<typeof requesterContext>;
export type InboxCounts = z.infer<typeof inboxCounts>;
export type InboxItem = z.infer<typeof inboxItem>;
export type InboxResponse = z.infer<typeof inboxResponse>;
export type ApproverViewResponse = z.infer<typeof approverViewResponse>;
export type AuditListResponse = z.infer<typeof auditListResponse>;
export type AuditTimelineResponse = z.infer<typeof auditTimelineResponse>;
export type NotificationDto = z.infer<typeof notificationDto>;
export type NotificationListResponse = z.infer<typeof notificationListResponse>;
export type ConflictDetails = z.infer<typeof conflictDetails>;
