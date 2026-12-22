import type { Request, Response } from 'express';
import type {
  CreateManagerRequestInput,
  DecideManagerRequestInput,
  ManagerRequestQuery,
  PathPreviewInput,
  SaveWorkflowInput,
  UpdateUserInput,
  UserListQuery,
} from '@approveit/shared';
import { ManagerRequestService } from '../services/managerRequest.service.js';
import { UserAdminService } from '../services/userAdmin.service.js';
import { WorkflowService } from '../services/workflow.service.js';
import { AppError, ok } from '../utils/apiResponse.js';

const actorId = (req: Request): string => {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
};

const typeParam = (req: Request): PathPreviewInput['type'] => {
  const { type } = req.params;
  if (typeof type !== 'string') throw AppError.badRequest('Invalid request type');
  return type.toUpperCase() as PathPreviewInput['type'];
};

/** Admin-only endpoints: workflows, users and manager requests (FR-05..FR-10). */
export const AdminController = {
  async listWorkflows(_req: Request, res: Response) {
    res.json(ok(await WorkflowService.list()));
  },

  async getWorkflow(req: Request, res: Response) {
    res.json(ok(await WorkflowService.get(typeParam(req))));
  },

  async saveWorkflow(req: Request, res: Response) {
    res.json(ok(await WorkflowService.save(typeParam(req), req.body as SaveWorkflowInput, actorId(req))));
  },

  async previewWorkflow(req: Request, res: Response) {
    res.json(ok(await WorkflowService.preview(req.body as PathPreviewInput)));
  },

  async listUsers(req: Request, res: Response) {
    res.json(ok(await UserAdminService.list(req.query as unknown as UserListQuery)));
  },

  async updateUser(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    res.json(ok(await UserAdminService.update(id, req.body as UpdateUserInput)));
  },

  async reportingTree(req: Request, res: Response) {
    const { userId } = req.query as { userId?: string };
    res.json(ok(await UserAdminService.tree(userId)));
  },

  async listManagerRequests(req: Request, res: Response) {
    res.json(ok(await ManagerRequestService.list(req.query as unknown as ManagerRequestQuery)));
  },

  async decideManagerRequest(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    res.json(ok(await ManagerRequestService.decide(actorId(req), id, req.body as DecideManagerRequestInput)));
  },

  // ── The employee side of a manager request ────────────────────────────────
  async myManagerRequests(req: Request, res: Response) {
    res.json(ok(await ManagerRequestService.mine(actorId(req))));
  },

  async createManagerRequest(req: Request, res: Response) {
    const created = await ManagerRequestService.create(
      actorId(req),
      req.body as CreateManagerRequestInput,
    );
    res.status(201).json(ok(created));
  },
};
