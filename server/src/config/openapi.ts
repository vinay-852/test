import {
  OpenApiGeneratorV3,
  OpenAPIRegistry,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  approverViewResponse,
  auditEventDto,
  auditListResponse,
  auditTimelineResponse,
  createRequestSchema,
  healthStatus,
  inboxItem,
  inboxResponse,
  leaveBalanceDto,
  loginResponse,
  notificationDto,
  notificationListResponse,
  requestDetailDto,
  requestDto,
  requestListResponse,
  userDto,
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

export const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: '3.0.3',
  info: { title: 'Approvelt API', version: '0.1.0', description: 'Approval workflow engine' },
  servers: [{ url: '/' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
});
