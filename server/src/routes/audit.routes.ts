import { Router } from 'express';
import { auditQuery, objectId } from '@approveit/shared';
import { z } from 'zod';
import { AuditController } from '../controllers/audit.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

export const auditRouter: Router = Router();

auditRouter.use(authenticate, authorize('HR', 'ADMIN'));

auditRouter.get('/', validate({ query: auditQuery }), (req, res, next) =>
  AuditController.list(req, res).catch(next),
);

auditRouter.get(
  '/:requestId',
  validate({ params: z.object({ requestId: objectId }) }),
  (req, res, next) => AuditController.timeline(req, res).catch(next),
);
