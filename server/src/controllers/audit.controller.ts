import type { Request, Response } from 'express';
import type { AuditQuery } from '@approveit/shared';
import { AuditService } from '../services/audit.service.js';
import { ok } from '../utils/apiResponse.js';

export const AuditController = {
  async list(req: Request, res: Response) {
    const result = await AuditService.list(req.query as unknown as AuditQuery);
    res.json(ok(result));
  },

  async timeline(req: Request, res: Response) {
    const { requestId } = req.params as { requestId: string };
    res.json(ok(await AuditService.timeline(requestId)));
  },
};
