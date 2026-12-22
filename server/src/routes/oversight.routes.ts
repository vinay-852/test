import { Router } from 'express';
import { allRequestsQuery } from '@approveit/shared';
import { OversightController } from '../controllers/oversight.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

export const oversightRouter: Router = Router();

// FR-24: every request across the organisation, for HR and Admin.
oversightRouter.get(
  '/all',
  authenticate,
  authorize('HR', 'ADMIN'),
  validate({ query: allRequestsQuery }),
  (req, res, next) => OversightController.allRequests(req, res).catch(next),
);
