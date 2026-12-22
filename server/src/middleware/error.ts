import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { isProd } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, fail } from '../utils/apiResponse.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`No route for ${req.method} ${req.path}`));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.status).json(fail({ code: err.code, message: err.message, details: err.details }));
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json(
      fail({
        code: 'VALIDATION_ERROR',
        message: 'Check the highlighted fields',
        details: err.flatten().fieldErrors,
      }),
    );
    return;
  }

  if (err instanceof Error && err.name === 'ValidationError') {
    res.status(400).json(fail({ code: 'VALIDATION_ERROR', message: err.message }));
    return;
  }

  if (err instanceof Error && err.name === 'MongoServerError' && 'code' in err && err.code === 11000) {
    res.status(409).json(fail({ code: 'CONFLICT', message: 'That value is already taken' }));
    return;
  }

  logger.error({ err, path: req.path }, 'Unhandled error');
  res.status(500).json(
    fail({
      code: 'INTERNAL',
      message: isProd ? 'Something went wrong. Nothing was changed.' : String(err),
    }),
  );
}
