import type { ApiError } from '@approveit/shared';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError['error']['code'],
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest = (message: string, details?: unknown) =>
    new AppError(400, 'VALIDATION_ERROR', message, details);
  static unauthorized = (message = 'Not signed in') => new AppError(401, 'UNAUTHORIZED', message);
  static forbidden = (message = 'You do not have access') => new AppError(403, 'FORBIDDEN', message);
  static notFound = (message = 'Not found') => new AppError(404, 'NOT_FOUND', message);
  static conflict = (message: string, details?: unknown) => new AppError(409, 'CONFLICT', message, details);
}

export const ok = <T>(data: T) => ({ success: true as const, data });
export const fail = (error: ApiError['error']) => ({ success: false as const, error });
