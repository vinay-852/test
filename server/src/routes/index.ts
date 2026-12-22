import { Router } from 'express';
import { approvalRouter } from './approval.routes.js';
import { auditRouter } from './audit.routes.js';
import { authRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';
import { notificationRouter } from './notification.routes.js';
import { requestRouter } from './request.routes.js';

export const apiRouter: Router = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/audit', auditRouter);
apiRouter.use('/requests', requestRouter);
apiRouter.use('/', approvalRouter);
