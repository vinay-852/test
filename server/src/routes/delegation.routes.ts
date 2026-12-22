import { Router } from 'express';
import { createDelegationSchema } from '@approveit/shared';
import { z } from 'zod';
import { DelegationController } from '../controllers/delegation.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

// Server-built schemas are zod 4; the middleware takes them structurally.
const bridge = <T>(schema: T) => schema as never;
const idParams = bridge(z.object({ id: z.string() }));

export const delegationRouter: Router = Router();

// Only people who approve can hand their approvals over. Everyone below reads
// and writes their own delegations only; the service enforces ownership.
delegationRouter.use(authenticate, authorize('MANAGER', 'HR'));

delegationRouter.get('/', (req, res, next) =>
  DelegationController.list(req, res).catch(next),
);

// Registered before `/:id` so "candidates" is never read as an id.
delegationRouter.get('/candidates', (req, res, next) =>
  DelegationController.candidates(req, res).catch(next),
);

delegationRouter.post('/', validate({ body: createDelegationSchema }), (req, res, next) =>
  DelegationController.create(req, res).catch(next),
);

delegationRouter.delete('/:id', validate({ params: idParams }), (req, res, next) =>
  DelegationController.remove(req, res).catch(next),
);
