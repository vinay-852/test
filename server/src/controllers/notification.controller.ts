import type { Request, Response } from 'express';
import type { PaginationQuery } from '@approveit/shared';
import { NotificationService } from '../services/notification.service.js';
import { AppError, ok } from '../utils/apiResponse.js';
import { validated } from '../middleware/validate.js';

const userIdOf = (req: Request): string => {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
};

export const NotificationController = {
  async list(req: Request, res: Response) {
    const result = await NotificationService.list(
      userIdOf(req),
      validated<PaginationQuery>(req, 'query'),
    );
    res.json(ok(result));
  },

  async read(req: Request, res: Response) {
    const { id } = validated<{ id: string }>(req, 'params');
    res.json(ok(await NotificationService.markRead(userIdOf(req), id)));
  },

  async readAll(req: Request, res: Response) {
    res.json(ok(await NotificationService.markAllRead(userIdOf(req))));
  },
};
