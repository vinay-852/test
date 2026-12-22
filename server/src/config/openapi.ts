import {
  OpenApiGeneratorV3,
  OpenAPIRegistry,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { healthStatus, loginResponse, userDto } from '@approveit/shared';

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

export const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: '3.0.3',
  info: { title: 'Approvelt API', version: '0.1.0', description: 'Approval workflow engine' },
  servers: [{ url: '/' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
});
