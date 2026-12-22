import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../utils/apiResponse.js';

/**
 * Schemas come from `@approveit/shared` (zod 3) while the server's own dependency
 * graph includes zod 4, so the structural type is all this middleware needs.
 */
export interface RequestSchema {
  // Structural on purpose: the shared package resolves zod 3 while this server resolves zod 4,
  // so the two ZodError classes are nominally different types.
  safeParse: (value: unknown) =>
    | { success: true; data: unknown }
    | { success: false; error: { issues: { path: (string | number)[]; message: string }[] } };
  strip?: () => RequestSchema;
  shape?: Record<string, unknown>;
}

interface Schemas {
  body?: RequestSchema;
  query?: RequestSchema;
  params?: RequestSchema;
}

const strip = (schema: RequestSchema): RequestSchema =>
  schema.strip && schema.shape ? schema.strip() : schema;

/** Parsed input for one request part, as produced by `validate`. */
export const validated = <T>(req: Request, part: 'body' | 'query' | 'params'): T =>
  ((req.validated?.[part] ?? req[part]) as T);

export const validate =
  (schemas: Schemas) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const details: Record<string, string[]> = {};
    for (const key of ['body', 'query', 'params'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = strip(schema).safeParse(req[key]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          const field = issue.path.join('.') || key;
          (details[field] ??= []).push(issue.message);
        }
        continue;
      }
      // Express 5 exposes `query` as a getter, so parsed values are stored beside it
      // and read back through `validated(req, 'query')`.
      (req.validated ??= {})[key] = result.data;
    }
    if (Object.keys(details).length > 0) {
      return next(AppError.badRequest('Check the highlighted fields', details));
    }
    next();
  };

