import type {
  CreateManagerRequestInput,
  DecideManagerRequestInput,
  ManagerRequestDto,
  ManagerRequestListResponse,
  ManagerRequestQuery,
} from '@approveit/shared';
import { Types } from 'mongoose';
import { ManagerRequestModel } from '../models/managerRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { buildPagination } from '../utils/pagination.js';
import { NotificationService } from './notification.service.js';
import { canManage, wouldLoop } from './userAdmin.service.js';

const POPULATE = [
  { path: 'employeeId', select: 'name role' },
  { path: 'currentManagerId', select: 'name' },
  { path: 'requestedManagerId', select: 'name' },
  { path: 'decidedBy', select: 'name' },
];

interface PersonRef {
  _id: { toString(): string };
  name: string;
  role?: string;
}

interface PopulatedManagerRequest {
  _id: { toString(): string };
  employeeId: PersonRef;
  currentManagerId: PersonRef | null;
  requestedManagerId: PersonRef;
  reason: string;
  status: ManagerRequestDto['status'];
  decidedBy: PersonRef | null;
  decidedAt: Date | null;
  decisionComment: string | null;
  createdAt: Date;
}

const toDto = (doc: PopulatedManagerRequest): ManagerRequestDto => ({
  id: doc._id.toString(),
  employee: {
    id: doc.employeeId._id.toString(),
    name: doc.employeeId.name,
    role: (doc.employeeId.role ?? 'EMPLOYEE') as ManagerRequestDto['employee']['role'],
  },
  currentManager: doc.currentManagerId
    ? { id: doc.currentManagerId._id.toString(), name: doc.currentManagerId.name }
    : null,
  requestedManager: {
    id: doc.requestedManagerId._id.toString(),
    name: doc.requestedManagerId.name,
  },
  reason: doc.reason,
  status: doc.status,
  decidedBy: doc.decidedBy ? { id: doc.decidedBy._id.toString(), name: doc.decidedBy.name } : null,
  decidedAt: doc.decidedAt ? doc.decidedAt.toISOString() : null,
  decisionComment: doc.decisionComment,
  createdAt: doc.createdAt.toISOString(),
});

export const ManagerRequestService = {
  /** An employee asks for a new reporting manager. One pending request each. */
  async create(employeeId: string, input: CreateManagerRequestInput): Promise<ManagerRequestDto> {
    const employee = await UserModel.findById(employeeId).select('name managerId').lean();
    if (!employee) throw AppError.unauthorized();

    if (employee.managerId?.toString() === input.requestedManagerId) {
      throw AppError.badRequest('That is already your reporting manager', {
        requestedManagerId: ['Pick somebody else'],
      });
    }

    const requested = await UserModel.findOne({ _id: input.requestedManagerId, isActive: true })
      .select('name role')
      .lean();
    if (!requested) {
      throw AppError.badRequest('That person does not exist', { requestedManagerId: ['Pick somebody else'] });
    }
    if (!canManage(requested.role)) {
      throw AppError.badRequest('Only a Manager or HR can be a reporting manager', {
        requestedManagerId: ['Choose a Manager or HR'],
      });
    }
    if (await wouldLoop(employeeId, input.requestedManagerId)) {
      throw AppError.badRequest('That would create a reporting loop', {
        requestedManagerId: ['Choose somebody above you in the hierarchy'],
      });
    }

    const pending = await ManagerRequestModel.exists({ employeeId, status: 'PENDING' });
    if (pending) {
      throw AppError.conflict('You already have a manager request waiting for an Admin');
    }

    const created = await ManagerRequestModel.create({
      employeeId,
      currentManagerId: employee.managerId ?? null,
      requestedManagerId: input.requestedManagerId,
      reason: input.reason,
      status: 'PENDING',
    });

    const doc = await ManagerRequestModel.findById(created._id).populate(POPULATE);
    if (!doc) throw AppError.badRequest('Could not raise the request');
    return toDto(doc as unknown as PopulatedManagerRequest);
  },

  async list(query: ManagerRequestQuery): Promise<ManagerRequestListResponse> {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;

    const { skip, limit } = buildPagination(query);
    const [docs, total, pending, decided] = await Promise.all([
      ManagerRequestModel.find(filter)
        .populate(POPULATE)
        .sort({ status: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ManagerRequestModel.countDocuments(filter),
      ManagerRequestModel.countDocuments({ status: 'PENDING' }),
      ManagerRequestModel.countDocuments({ status: { $ne: 'PENDING' } }),
    ]);

    return {
      items: docs.map((doc) => toDto(doc as unknown as PopulatedManagerRequest)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      counts: { pending, decided },
    };
  },

  /** The caller's own requests, newest first — shown on their dashboard. */
  async mine(employeeId: string): Promise<ManagerRequestDto[]> {
    const docs = await ManagerRequestModel.find({ employeeId })
      .populate(POPULATE)
      .sort({ createdAt: -1 })
      .limit(5);
    return docs.map((doc) => toDto(doc as unknown as PopulatedManagerRequest));
  },

  /**
   * Admin decision. Approving rewrites the employee's reporting manager for new
   * requests only; requests already in progress keep their current approver.
   */
  async decide(
    adminId: string,
    id: string,
    input: DecideManagerRequestInput,
  ): Promise<ManagerRequestDto> {
    const request = await ManagerRequestModel.findById(id).populate(POPULATE);
    if (!request) throw AppError.notFound('That manager request does not exist');
    if (request.status !== 'PENDING') {
      throw AppError.conflict('That request was already decided');
    }

    const employee = await UserModel.findById(request.employeeId).select('name managerId').lean();
    if (!employee) throw AppError.notFound('The employee no longer exists');

    const requestedManagerId = request.requestedManagerId._id
      ? request.requestedManagerId._id.toString()
      : new Types.ObjectId(request.requestedManagerId as unknown as string).toString();
    const requestedManager = request.requestedManagerId as unknown as { name?: string };
    const requestedName = requestedManager.name ?? 'the new manager';

    if (input.action === 'APPROVE') {
      if (await wouldLoop(employee._id.toString(), requestedManagerId)) {
        throw AppError.badRequest('That would create a reporting loop');
      }
      await UserModel.updateOne(
        { _id: employee._id },
        { $set: { managerId: new Types.ObjectId(requestedManagerId) } },
      );
    }

    request.status = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    request.decidedBy = new Types.ObjectId(adminId);
    request.decidedAt = new Date();
    request.decisionComment = input.comment ?? null;
    await request.save();

    await NotificationService.notify({
      userId: employee._id.toString(),
      type: 'DECISION',
      title:
        input.action === 'APPROVE' ? 'Your manager request was approved' : 'Your manager request was rejected',
      body:
        input.action === 'APPROVE'
          ? `${requestedName} is now your reporting manager`
          : (input.comment ?? 'An Admin rejected the request'),
    });

    if (input.action === 'APPROVE') {
      await NotificationService.notify({
        userId: requestedManagerId,
        type: 'SYSTEM',
        title: 'You have a new team member',
        body: `${employee.name} now reports to you for new requests`,
      });
    }

    const fresh = await ManagerRequestModel.findById(id).populate(POPULATE);
    if (!fresh) throw AppError.badRequest('Could not decide the request');
    return toDto(fresh as unknown as PopulatedManagerRequest);
  },
};
