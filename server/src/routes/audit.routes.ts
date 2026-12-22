import { Router } from 'express';
import { auditQuery } from '@approveit/shared';
import { z } from 'zod';
import { AuditController } from '../controllers/audit.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

// Server-built schemas are zod 4; the middleware takes them structurally.
const bridge = <T>(schema: T) => schema as never;

export const auditRouter: Router = Router();

auditRouter.use(authenticate, authorize('HR', 'ADMIN'));

auditRouter.get('/', validate({ query: auditQuery }), (req, res, next) =>
  AuditController.list(req, res).catch(next),
);

auditRouter.get(
  '/:requestId',
  validate({ params: bridge(z.object({ requestId: z.string() })) }),
  (req, res, next) => AuditController.timeline(req, res).catch(next),
);
