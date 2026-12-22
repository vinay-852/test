import { Router } from 'express';
import { adminRouter, managerRequestRouter } from './admin.routes.js';
import { approvalRouter } from './approval.routes.js';
import { auditRouter } from './audit.routes.js';
import { authRouter } from './auth.routes.js';
import { delegationRouter } from './delegation.routes.js';
import { healthRouter } from './health.routes.js';
import { notificationRouter } from './notification.routes.js';
import { oversightRouter } from './oversight.routes.js';
import { requestRouter } from './request.routes.js';

export const apiRouter: Router = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/audit', auditRouter);
// Mounted before `/requests` so `GET /requests/all` is not read as a request id.
apiRouter.use('/requests', oversightRouter);
apiRouter.use('/requests', requestRouter);
apiRouter.use('/manager-requests', managerRequestRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/delegations', delegationRouter);
apiRouter.use('/', approvalRouter);
