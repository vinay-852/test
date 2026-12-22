import type { Request, Response } from 'express';
import { HealthService } from '../services/health.service.js';
import { ok } from '../utils/apiResponse.js';

export const HealthController = {
  get(_req: Request, res: Response) {
    res.json(ok(HealthService.getHealthStatus()));
  },
};
