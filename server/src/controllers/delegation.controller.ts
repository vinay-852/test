import type { Request, Response } from 'express';
import type { CreateDelegationInput } from '@approveit/shared';
import { DelegationService } from '../services/delegation.service.js';
import { AppError, ok } from '../utils/apiResponse.js';

const actorOf = (req: Request): { id: string; role: NonNullable<Request['user']>['role'] } => {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
};

export const DelegationController = {
  async list(req: Request, res: Response) {
    res.json(ok(await DelegationService.list(actorOf(req))));
  },

  async candidates(req: Request, res: Response) {
    res.json(ok(await DelegationService.candidates(actorOf(req))));
  },

  async create(req: Request, res: Response) {
    const delegation = await DelegationService.create(
      actorOf(req),
      req.body as CreateDelegationInput,
    );
    res.status(201).json(ok(delegation));
  },

  async remove(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    res.json(ok(await DelegationService.remove(actorOf(req), id)));
  },
};
