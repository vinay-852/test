import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/apiResponse.js';

interface Schemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

const strip = <T extends z.ZodType>(schema: T): T =>
  (schema instanceof z.ZodObject ? schema.strip() : schema) as T;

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
      req[key] = result.data;
    }
    if (Object.keys(details).length > 0) {
      return next(AppError.badRequest('Check the highlighted fields', details));
    }
    next();
  };
