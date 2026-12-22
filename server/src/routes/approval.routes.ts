import { Router } from 'express';
import { decisionSchema, inboxQuery } from '@approveit/shared';
import { z } from 'zod';
import { ApprovalController } from '../controllers/approval.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

// Server-built schemas are zod 4; the middleware takes them structurally.
const bridge = <T>(schema: T) => schema as never;
const idParams = bridge(z.object({ id: z.string() }));

export const approvalRouter: Router = Router();

// Approvers only: Managers, HR and Admin. Applied per route so the router can
// sit at `/` beside the requester-owned `/requests` routes.
approvalRouter.get(
  '/inbox',
  authenticate,
  authorize('MANAGER', 'HR', 'ADMIN'),
  validate({ query: inboxQuery }),
  (req, res, next) => ApprovalController.inbox(req, res).catch(next),
);

approvalRouter.get(
  '/requests/:id/approver-view',
  authenticate,
  authorize('MANAGER', 'HR', 'ADMIN'),
  validate({ params: idParams }),
  (req, res, next) => ApprovalController.approverView(req, res).catch(next),
);

approvalRouter.post(
  '/requests/:id/decision',
  authenticate,
  authorize('MANAGER', 'HR', 'ADMIN'),
  validate({ params: idParams, body: decisionSchema }),
  (req, res, next) => ApprovalController.decide(req, res).catch(next),
);
