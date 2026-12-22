import {
  OpenApiGeneratorV3,
  OpenAPIRegistry,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
// zod-to-openapi is built for zod 4, while request validation uses the shared zod 3 schemas.
// This module owns the zod 4 mirror of the wire shapes so the docs stay precise without
// duplicating runtime logic: the schemas here only describe responses and request bodies.
import { z } from 'zod';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data }).openapi('Envelope');

const errorEnvelope = z
  .object({
    success: z.literal(false),
    error: z.object({
      code: z.enum([
        'VALIDATION_ERROR',
        'UNAUTHORIZED',
        'FORBIDDEN',
        'NOT_FOUND',
        'CONFLICT',
        'RATE_LIMITED',
        'INTERNAL',
      ]),
      message: z.string(),
      details: z.unknown().optional(),
    }),
  })
  .openapi('ErrorEnvelope');

const bearer = [{ bearerAuth: [] }];
const json = <T extends z.ZodTypeAny>(schema: T) => ({ content: { 'application/json': { schema } } });
const id = z.string().regex(/^[a-f\d]{24}$/i).openapi({ example: '507f1f77bcf86cd799439011' });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ example: '2026-12-21' });
const datetime = z.string().datetime().openapi({ example: '2026-12-16T08:24:00.000Z' });
const page = z.coerce.number().int().min(1).default(1).openapi({ example: 1 });
const pageSize = z.coerce.number().int().min(1).max(100).default(10).openapi({ example: 10 });

// ── Shared shapes ───────────────────────────────────────────────────────────

const role = z.enum(['EMPLOYEE', 'MANAGER', 'HR', 'ADMIN']).openapi('Role');
const status = z
  .enum(['PENDING', 'APPROVED', 'REJECTED', 'SENT_BACK', 'WITHDRAWN', 'CANCELLED', 'ESCALATED'])
  .openapi('RequestStatus');
const type = z.enum(['LEAVE', 'WFH', 'EXPENSE']).openapi('RequestType');
const person = z.object({ id, name: z.string() }).openapi('Person');
const approver = person.extend({ role: z.string() }).openapi('Approver');

const userDto = z
  .object({
    id,
    name: z.string().openapi({ example: 'Alex Smith' }),
    email: z.string().openapi({ example: 'alex.smith@approveit.test' }),
    role,
    managerId: id.nullable(),
    isActive: z.boolean(),
    createdAt: datetime,
  })
  .openapi('User');

const loginResponse = z.object({ token: z.string(), user: userDto }).openapi('LoginResponse');

const healthStatus = z
  .object({ status: z.enum(['UP', 'DOWN']), database: z.enum(['UP', 'DOWN']), timestamp: datetime })
  .openapi('Health');

const stepStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SENT_BACK', 'SKIPPED', 'ESCALATED']);

const requestStep = z
  .object({
    index: z.number().int().min(1),
    role: z.enum(['MANAGER', 'HR']),
    approver: approver.nullable(),
    status: stepStatus,
    actedAt: datetime.nullable(),
    comment: z.string().nullable(),
    onBehalfOf: z.string().nullable().openapi({ description: 'Delegate who acted for the approver' }),
  })
  .openapi('RequestStep');

const requestDto = z
  .object({
    id,
    type,
    status,
    requester: person,
    category: z.string().nullable(),
    dates: z.object({ from: date, to: date, workingDays: z.number().int().min(0) }),
    amount: z.number().nullable(),
    reason: z.string(),
    currentStep: z.object({
      index: z.number().int().min(1),
      total: z.number().int().min(1),
      approver: approver.nullable(),
      dueAt: datetime.nullable(),
      timeoutHours: z.number().int().min(1),
    }),
    steps: z.array(requestStep),
    balanceImpact: z.string(),
    raisedAt: datetime,
    updatedAt: datetime,
    canWithdraw: z.boolean(),
    canCancel: z.boolean(),
    canEdit: z.boolean(),
  })
  .openapi('Request');

const auditEventDto = z
  .object({
    id,
    requestId: id,
    type: z.enum([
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
    ]),
    actor: person.nullable(),
    message: z.string(),
    at: datetime,
    onBehalfOf: z.string().nullable(),
  })
  .openapi('AuditEvent');

const requestDetailDto = requestDto.extend({ history: z.array(auditEventDto) }).openapi('RequestDetail');

const paginated = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  });

const requestListResponse = paginated(requestDto).openapi('RequestList');
const leaveBalanceDto = z
  .object({
    year: z.number().int(),
    entitled: z.number(),
    used: z.number(),
    pending: z.number(),
    available: z.number(),
  })
  .openapi('LeaveBalance');

const inboxItem = requestDto
  .extend({
    stepIndex: z.number().int().min(1),
    onBehalfOf: person.nullable(),
    dueAt: datetime.nullable(),
    timeoutHours: z.number().int().min(1),
    version: z.number().int().nonnegative().openapi({ description: 'Echo back with the decision' }),
  })
  .openapi('InboxItem');

const inboxResponse = paginated(inboxItem)
  .extend({
    counts: z.object({
      waiting: z.number().int().nonnegative(),
      delegated: z.number().int().nonnegative(),
      decided: z.number().int().nonnegative(),
      over24h: z.number().int().nonnegative(),
    }),
  })
  .openapi('Inbox');

const approverViewResponse = z
  .object({
    request: requestDto,
    context: z.object({
      availableLeaveDays: z.number(),
      approvedThisYear: z.number().int(),
      rejectedThisYear: z.number().int(),
      teamLeaveConflicts: z.array(z.object({ name: z.string(), from: date, to: date })),
    }),
    dueAt: datetime.nullable(),
    timeoutHours: z.number().int().min(1),
    onBehalfOf: person.nullable(),
    version: z.number().int().nonnegative(),
  })
  .openapi('ApproverView');

const auditListResponse = paginated(auditEventDto).openapi('AuditList');
const auditTimelineResponse = z.object({ requestId: id, items: z.array(auditEventDto) }).openapi('AuditTimeline');

const notificationDto = z
  .object({
    id,
    type: z.enum(['APPROVAL_NEEDED', 'DECISION', 'DELEGATION', 'ESCALATION', 'SYSTEM']),
    title: z.string(),
    body: z.string(),
    requestId: id.nullable(),
    read: z.boolean(),
    createdAt: datetime,
  })
  .openapi('Notification');

const notificationListResponse = z
  .object({ items: z.array(notificationDto), unreadCount: z.number().int().nonnegative() })
  .openapi('NotificationList');

const delegationDto = z
  .object({
    id,
    fromUser: person.extend({ role }),
    toUser: person.extend({ role }),
    from: date,
    to: date,
    status: z.enum(['ACTIVE', 'SCHEDULED', 'ENDED']),
    usedCount: z.number().int().nonnegative(),
    createdAt: datetime,
  })
  .openapi('Delegation');

const delegationCandidate = person.extend({ role }).openapi('DelegationCandidate');
const delegationListResponse = z.object({ items: z.array(delegationDto) }).openapi('DelegationList');
const delegationCandidatesResponse = z
  .object({ items: z.array(delegationCandidate) })
  .openapi('DelegationCandidates');

const workflowConditionSchema = z
  .object({ field: z.enum(['DAYS', 'AMOUNT']), operator: z.enum(['GT', 'GTE', 'LT']), value: z.number() })
  .openapi('WorkflowCondition');

const workflowStepSchema = z
  .object({
    index: z.number().int().min(1),
    role: z.enum(['MANAGER', 'HR']),
    timeoutHours: z.number().int().min(1).max(168),
    condition: workflowConditionSchema.nullable(),
  })
  .openapi('WorkflowStep');

const saveWorkflowSchema = z
  .object({
    name: z.string().min(2).max(60),
    active: z.boolean().default(true),
    steps: z.array(workflowStepSchema).min(1).max(5),
  })
  .openapi('SaveWorkflow');

const workflowDto = saveWorkflowSchema
  .extend({
    type,
    inProgress: z.number().int().nonnegative(),
    updatedAt: datetime,
  })
  .openapi('Workflow');

const workflowListResponse = z.object({ items: z.array(workflowDto) }).openapi('WorkflowList');

const pathPreviewSchema = z
  .object({
    type,
    workingDays: z.number().int().min(0).default(4),
    amount: z.number().min(0).default(0),
    steps: z.array(workflowStepSchema).optional(),
  })
  .openapi('PathPreviewInput');

const pathPreviewResponse = z
  .object({
    type,
    workingDays: z.number().int(),
    amount: z.number(),
    steps: z.array(
      workflowStepSchema.extend({
        skipped: z.boolean(),
        reason: z.string().nullable(),
        approverName: z.string().nullable(),
      }),
    ),
  })
  .openapi('PathPreview');

const userListItemDto = userDto
  .extend({
    managerName: z.string().nullable(),
    leaveEntitled: z.number(),
    leaveUsed: z.number(),
  })
  .openapi('UserListItem');

const userListResponse = paginated(userListItemDto).openapi('UserList');

const updateUserSchema = z
  .object({ role, managerId: id.nullable(), leaveEntitled: z.number().min(0).max(60) })
  .openapi('UpdateUser');

const reportingTreeResponse = z
  .object({
    userId: id.nullable(),
    items: z.array(
      userDto.extend({
        depth: z.number().int().min(0),
        managerName: z.string().nullable(),
        isSelf: z.boolean(),
        wouldLoop: z.boolean(),
      }),
    ),
  })
  .openapi('ReportingTree');

const managerRequestDto = z
  .object({
    id,
    employee: person.extend({ role }),
    currentManager: person.nullable(),
    requestedManager: person,
    reason: z.string(),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
    decidedBy: person.nullable(),
    decidedAt: datetime.nullable(),
    createdAt: datetime,
  })
  .openapi('ManagerRequest');

const managerRequestListResponse = paginated(managerRequestDto).openapi('ManagerRequestList');
const createManagerRequestSchema = z
  .object({ requestedManagerId: id, reason: z.string().min(3).max(250) })
  .openapi('CreateManagerRequest');
const decisionBody = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'SEND_BACK']),
    comment: z.string().max(300).optional().openapi({ description: 'Required for REJECT and SEND_BACK' }),
    version: z.number().int().nonnegative(),
  })
  .openapi('Decision');

const allRequestsQuery = z
  .object({
    page,
    pageSize,
    type: type.optional(),
    status: status.optional(),
    requesterId: id.optional(),
    from: date.optional(),
    to: date.optional(),
    search: z.string().max(120).optional(),
  })
  .openapi('AllRequestsQuery');

const allRequestsResponse = paginated(requestDto).openapi('AllRequests');

// ── Components ──────────────────────────────────────────────────────────────

for (const [name, schema] of Object.entries({
  ErrorEnvelope: errorEnvelope,
  Health: healthStatus,
  User: userDto,
  LoginResponse: loginResponse,
  Request: requestDto,
  RequestDetail: requestDetailDto,
  RequestList: requestListResponse,
  LeaveBalance: leaveBalanceDto,
  Inbox: inboxResponse,
  ApproverView: approverViewResponse,
  AuditEvent: auditEventDto,
  AuditList: auditListResponse,
  AuditTimeline: auditTimelineResponse,
  Notification: notificationDto,
  NotificationList: notificationListResponse,
  Delegation: delegationDto,
  DelegationList: delegationListResponse,
  DelegationCandidates: delegationCandidatesResponse,
  Workflow: workflowDto,
  WorkflowList: workflowListResponse,
  SaveWorkflow: saveWorkflowSchema,
  PathPreview: pathPreviewResponse,
  UserListItem: userListItemDto,
  UserList: userListResponse,
  UpdateUser: updateUserSchema,
  ReportingTree: reportingTreeResponse,
  ManagerRequest: managerRequestDto,
  ManagerRequestList: managerRequestListResponse,
  CreateManagerRequest: createManagerRequestSchema,
  Decision: decisionBody,
  AllRequests: allRequestsResponse,
})) {
  registry.register(name, schema as z.ZodTypeAny);
}

// ── Health ──────────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/health',
  tags: ['Health'],
  summary: 'Database health check',
  responses: { 200: { description: 'Service state', ...json(envelope(healthStatus)) } },
});

// ── Auth ────────────────────────────────────────────────────────────────────

const registerBody = z
  .object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(8),
    confirmPassword: z.string().min(8),
  })
  .openapi('RegisterInput');

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/register',
  tags: ['Auth'],
  summary: 'Create an Employee account',
  description: 'Role and manager cannot be chosen: new accounts are EMPLOYEE with no manager.',
  request: { body: { ...json(registerBody) } },
  responses: {
    201: { description: 'Account created', ...json(envelope(loginResponse)) },
    400: { description: 'Weak password, mismatched confirmation or invalid email', ...json(errorEnvelope) },
    409: { description: 'Email already registered', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/login',
  tags: ['Auth'],
  summary: 'Sign in and receive an 8-hour JWT',
  request: { body: { ...json(z.object({ email: z.string(), password: z.string() })) } },
  responses: {
    200: { description: 'Signed in', ...json(envelope(loginResponse)) },
    401: { description: 'Invalid email or password', ...json(errorEnvelope) },
    429: { description: 'Too many attempts', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/logout',
  tags: ['Auth'],
  summary: 'End the session (the token is dropped client-side)',
  security: bearer,
  responses: { 204: { description: 'Signed out' }, 401: { description: 'Not signed in' } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/auth/me',
  tags: ['Auth'],
  summary: 'Current user',
  security: bearer,
  responses: {
    200: { description: 'Current user', ...json(envelope(userDto)) },
    401: { description: 'Not signed in', ...json(errorEnvelope) },
  },
});

// ── Requests ────────────────────────────────────────────────────────────────

const createRequestBody = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('LEAVE'),
    category: z.enum(['CASUAL', 'ANNUAL', 'SICK', 'UNPAID']),
    from: date,
    to: date,
    reason: z.string().min(3).max(250),
  }),
  z.object({ type: z.literal('WFH'), from: date, to: date, reason: z.string().min(3).max(250) }),
  z.object({
    type: z.literal('EXPENSE'),
    category: z.string().min(2).max(40),
    amount: z.number().positive(),
    expenseDate: date,
    description: z.string().min(3).max(250),
  }),
]).openapi('CreateRequest');

const listQuery = z
  .object({
    page,
    pageSize,
    status: status.optional(),
    type: type.optional(),
    search: z.string().max(120).optional(),
    sortBy: z.enum(['updatedAt', 'raisedAt', 'status']).default('raisedAt'),
    sortDir: z.enum(['asc', 'desc']).default('desc'),
  })
  .openapi('RequestListQuery');

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests',
  tags: ['Requests'],
  summary: 'Raise a leave, WFH or expense request',
  description:
    'The server computes the approval path from the saved workflow: the reporting manager, plus HR when leave exceeds 3 working days or an expense exceeds ₹5,000.',
  security: bearer,
  request: { body: { ...json(createRequestBody) } },
  responses: {
    201: { description: 'Raised', ...json(envelope(requestDetailDto)) },
    400: { description: 'Invalid dates or no reporting manager', ...json(errorEnvelope) },
    409: { description: 'Overlaps approved leave or exceeds the balance', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests',
  tags: ['Requests'],
  summary: 'Your requests, newest first, with filters and paging',
  security: bearer,
  request: { query: listQuery },
  responses: { 200: { description: 'A page of requests', ...json(envelope(requestListResponse)) } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/balance',
  tags: ['Requests'],
  summary: 'Your leave balance for the current year',
  security: bearer,
  responses: { 200: { description: 'Balance', ...json(envelope(leaveBalanceDto)) } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/{id}',
  tags: ['Requests'],
  summary: 'One request with its audit history',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: {
    200: { description: 'Request', ...json(envelope(requestDetailDto)) },
    404: { description: 'Not yours, or it does not exist', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/withdraw',
  tags: ['Requests'],
  summary: 'Withdraw while pending or sent back',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: {
    200: { description: 'Withdrawn', ...json(envelope(requestDetailDto)) },
    409: { description: 'Not in a state that can be withdrawn', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/cancel',
  tags: ['Requests'],
  summary: 'Cancel approved leave before it starts',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: {
    200: { description: 'Cancelled; the days are back in the balance', ...json(envelope(requestDetailDto)) },
    409: { description: 'Already started or not approved', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/requests/{id}/resubmit',
  tags: ['Requests'],
  summary: 'Edit and resubmit a sent-back request; approval restarts at step 1',
  security: bearer,
  request: { params: z.object({ id }), body: { ...json(createRequestBody) } },
  responses: {
    200: { description: 'Resubmitted', ...json(envelope(requestDetailDto)) },
    409: { description: 'Not sent back, or still invalid', ...json(errorEnvelope) },
  },
});

// ── Approvals ───────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/inbox',
  tags: ['Approvals'],
  summary: 'Approver inbox: waiting, delegated or decided',
  description: 'Longest-waiting first. Counts include items over 24 hours old.',
  security: bearer,
  request: {
    query: z.object({
      page,
      pageSize,
      tab: z.enum(['waiting', 'delegated', 'decided']).default('waiting'),
      type: type.optional(),
      search: z.string().max(80).optional(),
      sort: z.enum(['longest', 'newest']).default('longest'),
    }),
  },
  responses: {
    200: { description: 'Inbox page', ...json(envelope(inboxResponse)) },
    403: { description: 'Managers and HR only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/{id}/approver-view',
  tags: ['Approvals'],
  summary: 'Request plus requester context for the current approver',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: {
    200: { description: 'Approver view', ...json(envelope(approverViewResponse)) },
    403: { description: 'Not waiting on you', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/decision',
  tags: ['Approvals'],
  summary: 'Approve, reject or send back the current step',
  description:
    'Reject and send back need a comment. `version` is the value from the inbox or approver view; a stale value returns 409 with what changed.',
  security: bearer,
  request: { params: z.object({ id }), body: { ...json(decisionBody) } },
  responses: {
    200: { description: 'Decision applied', ...json(envelope(requestDto)) },
    400: { description: 'A comment is required', ...json(errorEnvelope) },
    409: { description: 'This request was just updated', ...json(errorEnvelope) },
  },
});

// ── Delegations ─────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/delegations',
  tags: ['Delegations'],
  summary: 'Your delegations, with ACTIVE / SCHEDULED / ENDED computed from today',
  security: bearer,
  responses: { 200: { description: 'Delegations', ...json(envelope(delegationListResponse)) } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/delegations/candidates',
  tags: ['Delegations'],
  summary: 'Managers and HR you can delegate to',
  security: bearer,
  responses: { 200: { description: 'Candidates', ...json(envelope(delegationCandidatesResponse)) } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/delegations',
  tags: ['Delegations'],
  summary: 'Create a delegation window',
  description: 'Self-delegation and circular delegations are refused with 409 and the conflicting window.',
  security: bearer,
  request: { body: { ...json(z.object({ toUserId: id, from: date, to: date })) } },
  responses: {
    201: { description: 'Created', ...json(envelope(delegationDto)) },
    409: { description: 'Circular delegation', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/v1/delegations/{id}',
  tags: ['Delegations'],
  summary: 'End a delegation now',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: { 204: { description: 'Ended' }, 404: { description: 'Not yours', ...json(errorEnvelope) } },
});

// ── Notifications ───────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/notifications',
  tags: ['Notifications'],
  summary: 'Your notifications with an unread count',
  security: bearer,
  request: { query: z.object({ page, pageSize }) },
  responses: { 200: { description: 'Notifications', ...json(envelope(notificationListResponse)) } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/notifications/read-all',
  tags: ['Notifications'],
  summary: 'Mark every notification as read',
  security: bearer,
  responses: { 204: { description: 'Marked' } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/notifications/{id}/read',
  tags: ['Notifications'],
  summary: 'Mark one notification as read',
  security: bearer,
  request: { params: z.object({ id }) },
  responses: { 204: { description: 'Marked' }, 404: { description: 'Not found', ...json(errorEnvelope) } },
});

// ── Audit ───────────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/audit',
  tags: ['Audit'],
  summary: 'Every action in the system, newest first',
  security: bearer,
  request: {
    query: z.object({
      page,
      pageSize,
      requestId: z.string().max(64).optional(),
      actorId: z.string().max(64).optional(),
      action: z.string().max(32).optional(),
      from: z.string().max(40).optional(),
      to: z.string().max(40).optional(),
      search: z.string().max(80).optional(),
    }),
  },
  responses: {
    200: { description: 'Audit page', ...json(envelope(auditListResponse)) },
    403: { description: 'HR and Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/audit/{requestId}',
  tags: ['Audit'],
  summary: 'One request’s full timeline',
  security: bearer,
  request: { params: z.object({ requestId: id }) },
  responses: { 200: { description: 'Timeline', ...json(envelope(auditTimelineResponse)) } },
});

// ── Admin ───────────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/workflows',
  tags: ['Admin'],
  summary: 'The three workflows with their chains',
  security: bearer,
  responses: {
    200: { description: 'Workflows', ...json(envelope(workflowListResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/workflows/{type}',
  tags: ['Admin'],
  summary: 'One workflow',
  security: bearer,
  request: { params: z.object({ type }) },
  responses: { 200: { description: 'Workflow', ...json(envelope(workflowDto)) } },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/admin/workflows/{type}',
  tags: ['Admin'],
  summary: 'Save a workflow; applies to requests raised afterwards',
  security: bearer,
  request: { params: z.object({ type }), body: { ...json(saveWorkflowSchema) } },
  responses: {
    200: { description: 'Saved', ...json(envelope(workflowDto)) },
    400: { description: 'Every step needs an approver and a timeout', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/admin/workflows/preview',
  tags: ['Admin'],
  summary: 'Preview the chain for a number of days or an amount',
  security: bearer,
  request: { body: { ...json(pathPreviewSchema) } },
  responses: { 200: { description: 'Preview', ...json(envelope(pathPreviewResponse)) } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/users',
  tags: ['Admin'],
  summary: 'People, with their manager and leave usage',
  security: bearer,
  request: {
    query: z.object({ page, pageSize, search: z.string().max(120).optional(), role: role.optional() }),
  },
  responses: { 200: { description: 'Users', ...json(envelope(userListResponse)) } },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/admin/users/{id}',
  tags: ['Admin'],
  summary: 'Change a role, reporting manager or leave entitlement',
  description: 'Self-reporting and reporting loops are refused.',
  security: bearer,
  request: { params: z.object({ id }), body: { ...json(updateUserSchema) } },
  responses: {
    200: { description: 'Updated', ...json(envelope(userListItemDto)) },
    400: { description: 'That would create a reporting loop', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/users/tree',
  tags: ['Admin'],
  summary: 'Reporting hierarchy for the picker, with wouldLoop flags',
  security: bearer,
  request: { query: z.object({ userId: id.optional() }) },
  responses: { 200: { description: 'Tree', ...json(envelope(reportingTreeResponse)) } },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/manager-requests',
  tags: ['Admin'],
  summary: 'Manager-change requests to decide',
  security: bearer,
  request: { query: z.object({ page, pageSize, status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() }) },
  responses: { 200: { description: 'Requests', ...json(envelope(managerRequestListResponse)) } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/admin/manager-requests/{id}/decision',
  tags: ['Admin'],
  summary: 'Approve or reject a manager request',
  security: bearer,
  request: { params: z.object({ id }), body: { ...json(decisionBody) } },
  responses: {
    200: { description: 'Decided', ...json(envelope(managerRequestDto)) },
    400: { description: 'A comment is required to reject', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/manager-requests',
  tags: ['Admin'],
  summary: 'Ask an Admin to change your reporting manager (one pending at a time)',
  security: bearer,
  request: { body: { ...json(createManagerRequestSchema) } },
  responses: {
    201: { description: 'Raised', ...json(envelope(managerRequestDto)) },
    400: { description: 'Self-reporting, a loop, or a role that cannot manage', ...json(errorEnvelope) },
    409: { description: 'A request is already pending', ...json(errorEnvelope) },
  },
});

// ── Oversight ───────────────────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/all',
  tags: ['Oversight'],
  summary: 'Every request across the organisation, with combining filters',
  security: bearer,
  request: { query: allRequestsQuery },
  responses: {
    200: { description: 'A page of requests', ...json(envelope(allRequestsResponse)) },
    403: { description: 'HR or Admin only', ...json(errorEnvelope) },
  },
});

export const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: '3.0.3',
  info: {
    title: 'Approvelt API',
    version: '0.1.0',
    description: [
      'Approval workflow engine: leave, work-from-home and expense requests routed through a configurable chain.',
      '',
      'Every response uses one envelope: `{ success: true, data }` or `{ success: false, error: { code, message, details? } }`.',
      'Send the JWT from `POST /auth/login` as `Authorization: Bearer <token>`.',
      'Seeded demo accounts are listed in the README (password `Welcome@12`).',
    ].join('\n'),
    license: { name: 'Proprietary' },
  },
  servers: [
    { url: '/', description: 'This server' },
    { url: 'http://localhost:4000', description: 'Local development' },
  ],
});

openApiDocument.components ??= {};
openApiDocument.components.securitySchemes = {
  bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
};
openApiDocument.tags = [
  { name: 'Health', description: 'Liveness and database state' },
  { name: 'Auth', description: 'Register, sign in, current user' },
  { name: 'Requests', description: 'Raise, list, read, withdraw, cancel and resubmit your own requests' },
  { name: 'Approvals', description: 'Approver inbox, requester context and decisions' },
  { name: 'Delegations', description: 'Hand approvals to a colleague for a date range' },
  { name: 'Notifications', description: 'Bell feed and read state' },
  { name: 'Audit', description: 'System-wide action log (HR and Admin)' },
  { name: 'Admin', description: 'Workflows, users, reporting tree and manager requests' },
  { name: 'Oversight', description: 'Every request across the organisation' },
];
