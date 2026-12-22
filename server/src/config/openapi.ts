import {
  OpenApiGeneratorV3,
  OpenAPIRegistry,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  allRequestsQuery,
  allRequestsResponse,
  approverViewResponse,
  auditEventDto,
  auditListResponse,
  auditTimelineResponse,
  createDelegationSchema,
  createManagerRequestSchema,
  createRequestSchema,
  delegationCandidate,
  delegationCandidatesResponse,
  delegationDto,
  delegationListResponse,
  healthStatus,
  inboxItem,
  inboxResponse,
  leaveBalanceDto,
  loginResponse,
  managerRequestDto,
  managerRequestListResponse,
  notificationDto,
  notificationListResponse,
  pathPreviewResponse,
  pathPreviewSchema,
  reportingTreeResponse,
  requestDetailDto,
  requestDto,
  requestListResponse,
  saveWorkflowSchema,
  updateUserSchema,
  userDto,
  userListItemDto,
  userListResponse,
  workflowDto,
  workflowListResponse,
} from '@approveit/shared';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data }).openapi('Envelope');
const errorEnvelope = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});

const bearer = [{ bearerAuth: [] }];
const json = <T extends z.ZodTypeAny>(schema: T) => ({ content: { 'application/json': { schema } } });

const registerBody = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
  confirmPassword: z.string(),
});

registry.register('Health', healthStatus);
registry.register('User', userDto);
registry.register('LoginResponse', loginResponse);
registry.register('Error', errorEnvelope);

registry.registerPath({
  method: 'get',
  path: '/api/v1/health',
  tags: ['Health'],
  summary: 'Database health check',
  responses: { 200: { description: 'Service state', ...json(envelope(healthStatus)) } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/register',
  tags: ['Auth'],
  summary: 'Create an Employee account',
  request: { body: { ...json(registerBody) } },
  responses: {
    201: { description: 'Account created', ...json(envelope(loginResponse)) },
    409: { description: 'Email already registered', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/login',
  tags: ['Auth'],
  summary: 'Sign in and receive a JWT',
  request: { body: { ...json(z.object({ email: z.string(), password: z.string() })) } },
  responses: {
    200: { description: 'Signed in', ...json(envelope(loginResponse)) },
    401: { description: 'Invalid credentials', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/logout',
  tags: ['Auth'],
  summary: 'End the session (token is dropped client-side)',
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

registry.register('Request', requestDetailDto);
registry.register('RequestList', requestListResponse);
registry.register('LeaveBalance', leaveBalanceDto);
registry.register('CreateRequest', createRequestSchema);

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests',
  tags: ['Requests'],
  summary: 'Raise a leave, WFH or expense request',
  security: bearer,
  request: { body: { ...json(createRequestSchema) } },
  responses: {
    201: { description: 'Request raised at step 1', ...json(envelope(requestDetailDto)) },
    400: { description: 'No reporting manager, or invalid fields', ...json(errorEnvelope) },
    409: { description: 'Overlapping leave or insufficient balance', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests',
  tags: ['Requests'],
  summary: 'List your own requests with filters, sorting and paging',
  security: bearer,
  request: {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
      status: z.string().optional(),
      type: z.string().optional(),
      search: z.string().optional(),
      sortBy: z.enum(['updatedAt', 'raisedAt', 'status']).default('raisedAt'),
      sortDir: z.enum(['asc', 'desc']).default('desc'),
    }),
  },
  responses: {
    200: { description: 'A page of requests', ...json(envelope(requestListResponse)) },
    401: { description: 'Not signed in', ...json(errorEnvelope) },
  },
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
  summary: 'One of your requests with its history',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Request detail', ...json(envelope(requestDetailDto)) },
    404: { description: 'Not found or not yours', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/withdraw',
  tags: ['Requests'],
  summary: 'Withdraw a pending or sent-back request',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Withdrawn', ...json(envelope(requestDetailDto)) },
    409: { description: 'The request can no longer be withdrawn', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/cancel',
  tags: ['Requests'],
  summary: 'Cancel an approved leave that has not started',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Cancelled and balance restored', ...json(envelope(requestDetailDto)) },
    409: { description: 'Leave already started or not approved', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/requests/{id}/resubmit',
  tags: ['Requests'],
  summary: 'Edit a sent-back request and restart approval at step 1',
  security: bearer,
  request: { params: z.object({ id: z.string() }), body: { ...json(createRequestSchema) } },
  responses: {
    200: { description: 'Resubmitted', ...json(envelope(requestDetailDto)) },
    409: { description: 'The request is not sent back', ...json(errorEnvelope) },
  },
});

// ── Approvals ───────────────────────────────────────────────────────────────

registry.register('InboxItem', inboxItem);
registry.register('InboxResponse', inboxResponse);
registry.register('ApproverView', approverViewResponse);
registry.register('AuditEvent', auditEventDto);
registry.register('Notification', notificationDto);

const decisionBody = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'SEND_BACK']),
  comment: z.string().max(300).optional(),
  version: z.number().int().nonnegative(),
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/inbox',
  tags: ['Approvals'],
  summary: 'Requests waiting on the signed-in approver',
  security: bearer,
  request: {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
      tab: z.enum(['waiting', 'delegated', 'decided']).default('waiting'),
      type: z.enum(['LEAVE', 'WFH', 'EXPENSE']).optional(),
      search: z.string().optional(),
      sort: z.enum(['longest', 'newest']).default('longest'),
    }),
  },
  responses: {
    200: { description: 'Paged inbox with counts', ...json(envelope(inboxResponse)) },
    403: { description: 'Not an approver', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/{id}/approver-view',
  tags: ['Approvals'],
  summary: 'Request detail plus requester context for the current approver',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Approver view', ...json(envelope(approverViewResponse)) },
    403: { description: 'Not waiting on you', ...json(errorEnvelope) },
    404: { description: 'Request not found', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requests/{id}/decision',
  tags: ['Approvals'],
  summary: 'Approve, reject or send back the current step',
  security: bearer,
  request: { params: z.object({ id: z.string() }), body: { ...json(decisionBody) } },
  responses: {
    200: { description: 'The fresh request', ...json(envelope(requestDto)) },
    400: { description: 'A comment is required', ...json(errorEnvelope) },
    403: { description: 'Not waiting on you', ...json(errorEnvelope) },
    409: { description: 'Someone else acted first', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/audit',
  tags: ['Audit'],
  summary: 'System-wide action log (HR and Admin only)',
  security: bearer,
  request: {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
      requestId: z.string().optional(),
      actorId: z.string().optional(),
      action: z.string().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
    }),
  },
  responses: {
    200: { description: 'Paged audit log', ...json(envelope(auditListResponse)) },
    403: { description: 'HR or Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/audit/{requestId}',
  tags: ['Audit'],
  summary: "One request's full timeline",
  security: bearer,
  request: { params: z.object({ requestId: z.string() }) },
  responses: {
    200: { description: 'Timeline', ...json(envelope(auditTimelineResponse)) },
    403: { description: 'HR or Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/notifications',
  tags: ['Notifications'],
  summary: 'Notifications for the signed-in user with the unread count',
  security: bearer,
  responses: {
    200: { description: 'Notifications', ...json(envelope(notificationListResponse)) },
    401: { description: 'Not signed in', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/notifications/read-all',
  tags: ['Notifications'],
  summary: 'Mark every notification as read',
  security: bearer,
  responses: {
    200: { description: 'Marked', ...json(envelope(z.object({ unreadCount: z.number() }))) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/notifications/{id}/read',
  tags: ['Notifications'],
  summary: 'Mark one notification as read',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Marked', ...json(envelope(z.object({ unreadCount: z.number() }))) },
  },
});

// ── Delegations ─────────────────────────────────────────────────────────────

registry.register('Delegation', delegationDto);
registry.register('DelegationList', delegationListResponse);
registry.register('DelegationCandidate', delegationCandidate);

registry.registerPath({
  method: 'get',
  path: '/api/v1/delegations',
  tags: ['Delegations'],
  summary: 'Your delegations, live and past, with their status computed from today',
  security: bearer,
  responses: {
    200: { description: 'Your delegations', ...json(envelope(delegationListResponse)) },
    403: { description: 'Manager or HR only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/delegations/candidates',
  tags: ['Delegations'],
  summary: 'Managers and HR you can delegate to, excluding yourself',
  security: bearer,
  responses: {
    200: {
      description: 'Possible delegates',
      ...json(envelope(delegationCandidatesResponse)),
    },
    403: { description: 'Manager or HR only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/delegations',
  tags: ['Delegations'],
  summary: 'Hand your approvals to a Manager or HR user for a date range',
  security: bearer,
  request: { body: { ...json(createDelegationSchema) } },
  responses: {
    201: { description: 'Delegation created', ...json(envelope(delegationDto)) },
    400: { description: 'Self-delegation, or the end date precedes the start', ...json(errorEnvelope) },
    403: { description: 'Manager or HR only', ...json(errorEnvelope) },
    409: { description: 'Circular delegation', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/v1/delegations/{id}',
  tags: ['Delegations'],
  summary: 'End one of your delegations early',
  security: bearer,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Ended', ...json(envelope(z.object({ id: z.string() }))) },
    403: { description: 'Not your delegation', ...json(errorEnvelope) },
    404: { description: 'Not found', ...json(errorEnvelope) },
    409: { description: 'Already ended', ...json(errorEnvelope) },
  },
});

// ── Admin: workflows, users and manager requests ────────────────────────────

registry.register('Workflow', workflowDto);
registry.register('WorkflowList', workflowListResponse);
registry.register('PathPreview', pathPreviewResponse);
registry.register('UserListItem', userListItemDto);
registry.register('UserList', userListResponse);
registry.register('ReportingTree', reportingTreeResponse);
registry.register('ManagerRequest', managerRequestDto);
registry.register('ManagerRequestList', managerRequestListResponse);

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/workflows',
  tags: ['Admin'],
  summary: 'The three workflows, each previewed as a chain (FR-05)',
  security: bearer,
  responses: {
    200: { description: 'One workflow per request type', ...json(envelope(workflowListResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/workflows/{type}',
  tags: ['Admin'],
  summary: 'One workflow, or the default chain when none has been saved',
  security: bearer,
  request: { params: z.object({ type: z.enum(['LEAVE', 'WFH', 'EXPENSE']) }) },
  responses: {
    200: { description: 'The workflow', ...json(envelope(workflowDto)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/admin/workflows/{type}',
  tags: ['Admin'],
  summary: 'Save a workflow; it applies to requests raised afterwards (FR-06, FR-07)',
  security: bearer,
  request: {
    params: z.object({ type: z.enum(['LEAVE', 'WFH', 'EXPENSE']) }),
    body: { ...json(saveWorkflowSchema) },
  },
  responses: {
    200: { description: 'Saved', ...json(envelope(workflowDto)) },
    400: { description: 'No steps, or a step without an approver', ...json(errorEnvelope) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/admin/workflows/preview',
  tags: ['Admin'],
  summary: 'Run the chain for a sample request and flag the steps a condition skips',
  security: bearer,
  request: { body: { ...json(pathPreviewSchema) } },
  responses: {
    200: { description: 'The computed path', ...json(envelope(pathPreviewResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/users',
  tags: ['Admin'],
  summary: 'Users with their role, reporting manager and leave entitlement (FR-08)',
  security: bearer,
  request: {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
      search: z.string().optional(),
      role: z.enum(['EMPLOYEE', 'MANAGER', 'HR', 'ADMIN']).optional(),
    }),
  },
  responses: {
    200: { description: 'A page of users', ...json(envelope(userListResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/users/tree',
  tags: ['Admin'],
  summary: 'The reporting hierarchy for the picker, flagging choices that would loop (FR-09)',
  security: bearer,
  request: { query: z.object({ userId: z.string().optional() }) },
  responses: {
    200: { description: 'Flattened hierarchy with depth', ...json(envelope(reportingTreeResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/admin/users/{id}',
  tags: ['Admin'],
  summary: 'Change a role, reporting manager or leave entitlement (FR-08, FR-09)',
  security: bearer,
  request: { params: z.object({ id: z.string() }), body: { ...json(updateUserSchema) } },
  responses: {
    200: { description: 'Updated', ...json(envelope(userListItemDto)) },
    400: { description: 'Self-reporting, a loop, or a role that cannot manage', ...json(errorEnvelope) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
    404: { description: 'No such user', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/admin/manager-requests',
  tags: ['Admin'],
  summary: 'Manager requests waiting on an Admin, and the decided ones (FR-10)',
  security: bearer,
  request: {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
    }),
  },
  responses: {
    200: { description: 'Requests with counts', ...json(envelope(managerRequestListResponse)) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/admin/manager-requests/{id}/decision',
  tags: ['Admin'],
  summary: 'Approve (rewrites the reporting line) or reject a manager request',
  security: bearer,
  request: {
    params: z.object({ id: z.string() }),
    body: {
      ...json(
        z.object({
          action: z.enum(['APPROVE', 'REJECT']),
          comment: z.string().max(300).optional(),
          version: z.number().int().nonnegative(),
        }),
      ),
    },
  },
  responses: {
    200: { description: 'Decided', ...json(envelope(managerRequestDto)) },
    400: { description: 'A comment is required to reject', ...json(errorEnvelope) },
    403: { description: 'Admin only', ...json(errorEnvelope) },
    409: { description: 'Already decided', ...json(errorEnvelope) },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/manager-requests',
  tags: ['Admin'],
  summary: 'Your own manager requests, newest first',
  security: bearer,
  responses: {
    200: { description: 'Your manager requests', ...json(envelope(z.array(managerRequestDto))) },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/manager-requests',
  tags: ['Admin'],
  summary: 'Ask an Admin to change your reporting manager; one pending at a time',
  security: bearer,
  request: { body: { ...json(createManagerRequestSchema) } },
  responses: {
    201: { description: 'Raised', ...json(envelope(managerRequestDto)) },
    400: { description: 'Self-reporting, a loop, or a role that cannot manage', ...json(errorEnvelope) },
    409: { description: 'A request is already pending', ...json(errorEnvelope) },
  },
});

// ── Oversight: every request (FR-24) ────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/api/v1/requests/all',
  tags: ['Oversight'],
  summary: 'Every request across the organisation, with combining filters (FR-24)',
  security: bearer,
  request: { query: allRequestsQuery },
  responses: {
    200: { description: 'A page of requests', ...json(envelope(allRequestsResponse)) },
    403: { description: 'HR or Admin only', ...json(errorEnvelope) },
  },
});

export const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: '3.0.3',
  info: { title: 'Approvelt API', version: '0.1.0', description: 'Approval workflow engine' },
  servers: [{ url: '/' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
});
