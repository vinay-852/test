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
import { validated } from '../middleware/validate.js';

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
    res.json(ok(await WorkflowService.save(typeParam(req), validated<SaveWorkflowInput>(req, 'body'), actorId(req))));
  },

  async previewWorkflow(req: Request, res: Response) {
    res.json(ok(await WorkflowService.preview(validated<PathPreviewInput>(req, 'body'))));
  },

  async listUsers(req: Request, res: Response) {
    res.json(ok(await UserAdminService.list(validated<UserListQuery>(req, 'query'))));
  },

  async updateUser(req: Request, res: Response) {
    const { id } = validated<{ id: string }>(req, 'params');
    res.json(ok(await UserAdminService.update(id, validated<UpdateUserInput>(req, 'body'))));
  },

  async reportingTree(req: Request, res: Response) {
    const { userId } = validated<{ userId?: string }>(req, 'query');
    res.json(ok(await UserAdminService.tree(userId)));
  },

  async listManagerRequests(req: Request, res: Response) {
    res.json(ok(await ManagerRequestService.list(validated<ManagerRequestQuery>(req, 'query'))));
  },

  async decideManagerRequest(req: Request, res: Response) {
    const { id } = validated<{ id: string }>(req, 'params');
    res.json(ok(await ManagerRequestService.decide(actorId(req), id, validated<DecideManagerRequestInput>(req, 'body'))));
  },

  // ── The employee side of a manager request ────────────────────────────────
  async myManagerRequests(req: Request, res: Response) {
    res.json(ok(await ManagerRequestService.mine(actorId(req))));
  },

  async createManagerRequest(req: Request, res: Response) {
    const created = await ManagerRequestService.create(
      actorId(req),
      validated<CreateManagerRequestInput>(req, 'body'),
    );
    res.status(201).json(ok(created));
  },
};
