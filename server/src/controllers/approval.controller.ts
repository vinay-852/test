import type { Request, Response } from 'express';
import type { DecisionInput, InboxQuery } from '@approveit/shared';
import { ApprovalService } from '../services/approval.service.js';
import { AppError, ok } from '../utils/apiResponse.js';

const actorOf = (req: Request) => {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
};

export const ApprovalController = {
  async inbox(req: Request, res: Response) {
    const result = await ApprovalService.getInbox(actorOf(req), req.query as unknown as InboxQuery);
    res.json(ok(result));
  },

  async approverView(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    const result = await ApprovalService.getApproverView(actorOf(req), id);
    res.json(ok(result));
  },

  async decide(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    const result = await ApprovalService.decide(actorOf(req), id, req.body as DecisionInput);
    res.json(ok(result));
  },
};
