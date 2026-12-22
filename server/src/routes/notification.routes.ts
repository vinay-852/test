import { Router } from 'express';
import { paginationQuery } from '@approveit/shared';
import { z } from 'zod';
import { NotificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

// Server-built schemas are zod 4; the middleware takes them structurally.
const bridge = <T>(schema: T) => schema as never;

export const notificationRouter: Router = Router();

notificationRouter.use(authenticate);

notificationRouter.get('/', validate({ query: paginationQuery }), (req, res, next) =>
  NotificationController.list(req, res).catch(next),
);

notificationRouter.post('/read-all', (req, res, next) =>
  NotificationController.readAll(req, res).catch(next),
);

notificationRouter.post(
  '/:id/read',
  validate({ params: bridge(z.object({ id: z.string() })) }),
  (req, res, next) => NotificationController.read(req, res).catch(next),
);
