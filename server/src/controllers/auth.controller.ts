import type { Request, Response } from 'express';
import type { LoginInput, RegisterInput } from '@approveit/shared';
import { AuthService } from '../services/auth.service.js';
import { AppError, ok } from '../utils/apiResponse.js';
import { validated } from '../middleware/validate.js';

export const AuthController = {
  async register(req: Request, res: Response) {
    const result = await AuthService.register(validated<RegisterInput>(req, 'body'));
    res.status(201).json(ok(result));
  },

  async login(req: Request, res: Response) {
    const result = await AuthService.login(validated<LoginInput>(req, 'body'));
    res.json(ok(result));
  },

  logout(_req: Request, res: Response) {
    res.status(204).send();
  },

  async me(req: Request, res: Response) {
    if (!req.user) throw AppError.unauthorized();
    res.json(ok(await AuthService.getCurrentUser(req.user.id)));
  },
};
