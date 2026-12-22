import { Router } from 'express';
import { objectId, paginationQuery } from '@approveit/shared';
import { z } from 'zod';
import { NotificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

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
  validate({ params: z.object({ id: objectId }) }),
  (req, res, next) => NotificationController.read(req, res).catch(next),
);
