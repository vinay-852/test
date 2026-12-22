import { Router } from 'express';
import { loginSchema, registerSchema } from '@approveit/shared';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';

export const authRouter: Router = Router();

authRouter.post('/register', authLimiter, validate({ body: registerSchema }), (req, res, next) =>
  AuthController.register(req, res).catch(next),
);
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), (req, res, next) =>
  AuthController.login(req, res).catch(next),
);
authRouter.post('/logout', authenticate, AuthController.logout);
authRouter.get('/me', authenticate, (req, res, next) => AuthController.me(req, res).catch(next));
