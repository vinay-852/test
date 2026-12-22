import type { Request, Response } from 'express';
import type { AllRequestsQuery } from '@approveit/shared';
import { OversightService } from '../services/oversight.service.js';
import { ok } from '../utils/apiResponse.js';
import { validated } from '../middleware/validate.js';

export const OversightController = {
  async allRequests(req: Request, res: Response) {
    res.json(ok(await OversightService.allRequests(validated<AllRequestsQuery>(req, 'query'))));
  },
};
