import type { Request, Response } from 'express';
import type { AuditQuery } from '@approveit/shared';
import { AuditService } from '../services/audit.service.js';
import { ok } from '../utils/apiResponse.js';
import { validated } from '../middleware/validate.js';

export const AuditController = {
  async list(req: Request, res: Response) {
    const result = await AuditService.list(validated<AuditQuery>(req, 'query'));
    res.json(ok(result));
  },

  async timeline(req: Request, res: Response) {
    const { requestId } = validated<{ requestId: string }>(req, 'params');
    res.json(ok(await AuditService.timeline(requestId)));
  },
};
