import { z } from 'zod';
import { paginationQuery } from './common.js';

export const apiErrorCode = z.enum([
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL',
]);

export const apiError = z.object({
  success: z.literal(false),
  error: z.object({
    code: apiErrorCode,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export const apiSuccess = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data });

export const healthStatus = z.object({
  status: z.enum(['UP', 'DOWN']),
  database: z.enum(['UP', 'DOWN']),
  timestamp: z.string().datetime(),
});

export type ApiError = z.infer<typeof apiError>;
export type HealthStatus = z.infer<typeof healthStatus>;
export type PageQuery = z.infer<typeof paginationQuery>;
