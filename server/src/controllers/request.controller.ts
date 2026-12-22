import type { Request, Response } from 'express';
import type { CreateRequestInput, RequestListQuery } from '@approveit/shared';
import { RequestService } from '../services/request.service.js';
import { AppError, ok } from '../utils/apiResponse.js';

const userId = (req: Request): string => {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
};

const idParam = (req: Request): string => {
  const { id } = req.params;
  if (typeof id !== 'string') throw AppError.badRequest('Invalid id');
  return id;
};

export const RequestController = {
  async create(req: Request, res: Response) {
    const request = await RequestService.create(userId(req), req.body as CreateRequestInput);
    res.status(201).json(ok(request));
  },

  async listMine(req: Request, res: Response) {
    res.json(ok(await RequestService.listMine(userId(req), req.query as unknown as RequestListQuery)));
  },

  async detail(req: Request, res: Response) {
    res.json(ok(await RequestService.getById(idParam(req), userId(req))));
  },

  async withdraw(req: Request, res: Response) {
    res.json(ok(await RequestService.withdraw(idParam(req), userId(req))));
  },

  async cancel(req: Request, res: Response) {
    res.json(ok(await RequestService.cancel(idParam(req), userId(req))));
  },

  async resubmit(req: Request, res: Response) {
    res.json(ok(await RequestService.resubmit(idParam(req), userId(req), req.body as CreateRequestInput)));
  },

  async balance(req: Request, res: Response) {
    res.json(ok(await RequestService.balance(userId(req))));
  },
};
