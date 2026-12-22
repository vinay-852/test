import { Router } from 'express';
import { createRequestSchema, requestIdParams, requestListQuery } from '@approveit/shared';
import { RequestController } from '../controllers/request.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

export const requestRouter: Router = Router();

requestRouter.use(authenticate);

requestRouter.post('/', validate({ body: createRequestSchema }), (req, res, next) =>
  RequestController.create(req, res).catch(next),
);
requestRouter.get('/', validate({ query: requestListQuery }), (req, res, next) =>
  RequestController.listMine(req, res).catch(next),
);
requestRouter.get('/balance', (req, res, next) => RequestController.balance(req, res).catch(next));
requestRouter.get('/:id', validate({ params: requestIdParams }), (req, res, next) =>
  RequestController.detail(req, res).catch(next),
);
requestRouter.post('/:id/withdraw', validate({ params: requestIdParams }), (req, res, next) =>
  RequestController.withdraw(req, res).catch(next),
);
requestRouter.post('/:id/cancel', validate({ params: requestIdParams }), (req, res, next) =>
  RequestController.cancel(req, res).catch(next),
);
requestRouter.patch(
  '/:id/resubmit',
  validate({ params: requestIdParams, body: createRequestSchema }),
  (req, res, next) => RequestController.resubmit(req, res).catch(next),
);
