import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@approveit/shared';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { verifyToken } from '../utils/token.js';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role };
      /** Parsed input from `validate`, stored beside Express 5's read-only getters. */
      validated?: Partial<Record<'body' | 'query' | 'params', unknown>>;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(AppError.unauthorized());

  try {
    const { sub } = verifyToken(header.slice(7));
    const user = await UserModel.findOne({ _id: sub, isActive: true }).select('role').lean();
    if (!user) return next(AppError.unauthorized('Your account is no longer active'));
    req.user = { id: sub, role: user.role };
    next();
  } catch {
    next(AppError.unauthorized('Session expired, sign in again'));
  }
}

export const authorize =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
