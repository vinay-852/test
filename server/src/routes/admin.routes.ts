import { Router } from 'express';
import {
  createManagerRequestSchema,
  decideManagerRequestSchema,
  managerRequestIdParams,
  managerRequestQuery,
  pathPreviewSchema,
  saveWorkflowSchema,
  updateUserSchema,
  userIdParams,
  userListQuery,
  workflowTypeParams,
} from '@approveit/shared';
import { z } from 'zod';
import { AdminController } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

// Server-built schemas are zod 4; the middleware takes them structurally.
const bridge = <T>(schema: T) => schema as never;

export const adminRouter: Router = Router();

// Every route here is Admin-only; the server refuses anyone else with 403.
adminRouter.use(authenticate, authorize('ADMIN'));

// ── Workflows (FR-05..FR-07) ────────────────────────────────────────────────
adminRouter.get('/workflows', (req, res, next) => AdminController.listWorkflows(req, res).catch(next));

adminRouter.post('/workflows/preview', validate({ body: pathPreviewSchema }), (req, res, next) =>
  AdminController.previewWorkflow(req, res).catch(next),
);

adminRouter.get('/workflows/:type', validate({ params: workflowTypeParams }), (req, res, next) =>
  AdminController.getWorkflow(req, res).catch(next),
);

adminRouter.put(
  '/workflows/:type',
  validate({ params: workflowTypeParams, body: saveWorkflowSchema }),
  (req, res, next) => AdminController.saveWorkflow(req, res).catch(next),
);

// ── Users and the reporting line (FR-08, FR-09) ─────────────────────────────
adminRouter.get('/users', validate({ query: userListQuery }), (req, res, next) =>
  AdminController.listUsers(req, res).catch(next),
);

adminRouter.get(
  '/users/tree',
  validate({ query: bridge(z.object({ userId: z.string().optional() })) }),
  (req, res, next) => AdminController.reportingTree(req, res).catch(next),
);

adminRouter.patch('/users/:id', validate({ params: userIdParams, body: updateUserSchema }), (req, res, next) =>
  AdminController.updateUser(req, res).catch(next),
);

// ── Manager requests (FR-10) ────────────────────────────────────────────────
adminRouter.get('/manager-requests', validate({ query: managerRequestQuery }), (req, res, next) =>
  AdminController.listManagerRequests(req, res).catch(next),
);

adminRouter.post(
  '/manager-requests/:id/decision',
  validate({ params: managerRequestIdParams, body: decideManagerRequestSchema }),
  (req, res, next) => AdminController.decideManagerRequest(req, res).catch(next),
);

/**
 * The employee side of a manager request: raise one, and see your own. Kept
 * beside the Admin queue so the whole feature lives in one file.
 */
export const managerRequestRouter: Router = Router();

managerRequestRouter.use(authenticate);

managerRequestRouter.get('/', (req, res, next) => AdminController.myManagerRequests(req, res).catch(next));

managerRequestRouter.post(
  '/',
  validate({ body: createManagerRequestSchema }),
  (req, res, next) => AdminController.createManagerRequest(req, res).catch(next),
);
