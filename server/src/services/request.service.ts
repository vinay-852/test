import {
  type AuditEventDto,
  type CreateRequestInput,
  type LeaveBalanceDto,
  type RequestDetailDto,
  type RequestListQuery,
  type RequestListResponse,
  type Role,
} from '@approveit/shared';
import { Types } from 'mongoose';
import { AuditEventModel } from '../models/auditEvent.model.js';
import { LeaveBalanceModel } from '../models/leaveBalance.model.js';
import { RequestModel, type Request, type RequestDocument } from '../models/request.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { buildApprovalPath, type PlannedStep } from '../utils/approvalPath.js';
import { toAuditEventDto, toRequestDetailDto, toRequestDto, type PersonLookup } from '../utils/requestMappers.js';
import { countWorkingDays } from '../utils/workingDays.js';
import { workflowSourceFor } from './workflow.service.js';

const OPEN_LEAVE_STATUSES = ['PENDING', 'APPROVED'] as const;

interface Normalised {
  type: CreateRequestInput['type'];
  from: string;
  to: string;
  workingDays: number;
  reason: string;
  leaveCategory: Request['leaveCategory'];
  expenseCategory: string | null;
  amount: number | null;
  description: string | null;
}

function normalise(input: CreateRequestInput): Normalised {
  switch (input.type) {
    case 'LEAVE': {
      const workingDays = countWorkingDays(input.from, input.to);
      if (workingDays === 0) {
        throw AppError.badRequest('Pick at least one working day', {
          from: ['The range covers only weekends'],
        });
      }
      return {
        type: 'LEAVE',
        from: input.from,
        to: input.to,
        workingDays,
        reason: input.reason,
        leaveCategory: input.category,
        expenseCategory: null,
        amount: null,
        description: null,
      };
    }
    case 'WFH':
      return {
        type: 'WFH',
        from: input.from,
        to: input.to,
        workingDays: countWorkingDays(input.from, input.to),
        reason: input.reason,
        leaveCategory: null,
        expenseCategory: null,
        amount: null,
        description: null,
      };
    case 'EXPENSE':
      return {
        type: 'EXPENSE',
        from: input.expenseDate,
        to: input.expenseDate,
        workingDays: countWorkingDays(input.expenseDate, input.expenseDate),
        reason: input.description,
        leaveCategory: null,
        expenseCategory: input.category,
        amount: input.amount,
        description: input.description,
      };
  }
}

const currentYear = () => new Date().getFullYear();

async function balanceFor(userId: string) {
  const year = currentYear();
  const balance = await LeaveBalanceModel.findOneAndUpdate(
    { userId, year },
    { $setOnInsert: { userId, year } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  if (!balance) throw AppError.badRequest('Leave balance is unavailable');
  return balance;
}

function toBalanceDto(balance: {
  year: number;
  entitled: number;
  used: number;
  pending: number;
}): LeaveBalanceDto {
  return {
    year: balance.year,
    entitled: balance.entitled,
    used: balance.used,
    pending: balance.pending,
    available: balance.entitled - balance.used - balance.pending,
  };
}

async function peopleFor(ids: (string | null | undefined)[]): Promise<Map<string, PersonLookup>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const users = unique.length
    ? await UserModel.find({ _id: { $in: unique } }).select('name role').lean()
    : [];
  return new Map(
    users.map((user) => [user._id.toString(), { id: user._id.toString(), name: user.name, role: user.role }]),
  );
}

async function collectPeople(request: Request) {
  return peopleFor([
    request.requesterId.toString(),
    ...request.steps.map((step) => step.approverId?.toString()),
    ...request.steps.map((step) => step.onBehalfOfId?.toString()),
  ]);
}

async function requireHrApprover(): Promise<string | null> {
  const hr = await UserModel.findOne({ role: 'HR', isActive: true }).select('_id').lean();
  return hr ? hr._id.toString() : null;
}

function assertNoLeaveOverlap(existing: Pick<Request, 'from' | 'to'> | null, from: string, to: string) {
  if (!existing) return;
  if (from <= existing.to && to >= existing.from) {
    throw AppError.conflict(
      `Those dates overlap your existing leave (${existing.from} – ${existing.to})`,
      { from: ['Choose dates outside your other leave'] },
    );
  }
}

async function findOverlappingLeave(requesterId: string, from: string, to: string, excludeId?: string) {
  return RequestModel.findOne({
    requesterId,
    type: 'LEAVE',
    status: { $in: OPEN_LEAVE_STATUSES },
    from: { $lte: to },
    to: { $gte: from },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('from to')
    .lean();
}

async function writeAudit(entry: {
  requestId: string;
  actorId: string | null;
  type: AuditEventDto['type'];
  message: string;
  onBehalfOfId?: string | null;
}) {
  await AuditEventModel.create({
    requestId: entry.requestId,
    actorId: entry.actorId,
    type: entry.type,
    message: entry.message,
    onBehalfOfId: entry.onBehalfOfId ?? null,
  });
}

async function loadOwned(id: string, requesterId: string): Promise<RequestDocument> {
  const request = await RequestModel.findOne({ _id: id, requesterId });
  if (!request) throw AppError.notFound('Request not found');
  return request;
}

async function requireManager(requesterId: string) {
  const user = await UserModel.findById(requesterId).select('managerId name').lean();
  if (!user) throw AppError.unauthorized();
  return user;
}

const NO_MANAGER = 'No reporting manager yet. Ask an Admin to assign one.';

/** Approved leave can only be cancelled before its first day. */
const canCancel = (request: { status: string; type: string; dates: { from: string } }) =>
  request.status === 'APPROVED' &&
  request.type === 'LEAVE' &&
  request.dates.from > new Date().toISOString().slice(0, 10);

/** Shared by every mutation: the request DTO plus its audit trail. */
async function detailFor(request: RequestDocument, requesterId: string): Promise<RequestDetailDto> {
  const people = await collectPeople(request);
  const requester = people.get(request.requesterId.toString()) ?? {
    id: requesterId,
    name: 'You',
    role: 'EMPLOYEE',
  };
  const events = await AuditEventModel.find({ requestId: request._id }).sort({ at: 1, _id: 1 });
  const history = events.map((event) => toAuditEventDto(event, people));
  const detail = toRequestDetailDto(toRequestDto(request, people, requester), history);
  return { ...detail, canCancel: canCancel(detail) };
}

export const RequestService = {
  async create(requesterId: string, input: CreateRequestInput): Promise<RequestDetailDto> {
    const data = normalise(input);
    const requester = await requireManager(requesterId);

    if (!requester.managerId) throw AppError.badRequest(NO_MANAGER);

    const planned: PlannedStep[] = buildApprovalPath(
      data.type,
      { managerId: requester.managerId.toString(), hrId: await requireHrApprover() },
      { workingDays: data.workingDays, amount: data.amount ?? undefined },
      await workflowSourceFor(data.type),
    );

    if (data.type === 'LEAVE') {
      assertNoLeaveOverlap(
        await findOverlappingLeave(requesterId, data.from, data.to),
        data.from,
        data.to,
      );

      const balance = await balanceFor(requesterId);
      const available = balance.entitled - balance.used - balance.pending;
      if (data.workingDays > available) {
        throw AppError.conflict(
          `Only ${available} leave day${available === 1 ? '' : 's'} left for ${balance.year}`,
          { from: ['Shorten the range or pick unpaid leave'] },
        );
      }
    }

    const now = new Date();
    const firstStep = planned[0];
    const request = await RequestModel.create({
      type: data.type,
      status: 'PENDING',
      requesterId,
      managerId: requester.managerId,
      leaveCategory: data.leaveCategory,
      expenseCategory: data.expenseCategory,
      amount: data.amount,
      description: data.description,
      reason: data.reason,
      from: data.from,
      to: data.to,
      workingDays: data.workingDays,
      steps: planned.map((step, position) => ({
        index: step.index,
        role: step.role,
        approverId: step.approverId ? new Types.ObjectId(step.approverId) : null,
        status: 'PENDING' as const,
        actedAt: null,
        comment: null,
        onBehalfOfId: null,
        dueAt: position === 0 ? new Date(now.getTime() + step.timeoutHours * 3_600_000) : null,
        timeoutHours: step.timeoutHours,
      })),
      currentStepIndex: firstStep?.index ?? 1,
      balanceDays: data.type === 'LEAVE' ? data.workingDays : null,
    });

    if (data.type === 'LEAVE') {
      await LeaveBalanceModel.updateOne(
        { userId: requesterId, year: currentYear() },
        { $inc: { pending: data.workingDays } },
      );
    }

    const summary =
      data.type === 'EXPENSE'
        ? `raised an expense claim of ₹${(data.amount ?? 0).toLocaleString('en-IN')}`
        : data.type === 'LEAVE'
          ? `raised a leave request · ${data.from} – ${data.to} (${data.workingDays} working day${data.workingDays === 1 ? '' : 's'})`
          : `raised a work-from-home request · ${data.from} – ${data.to}`;

    await writeAudit({
      requestId: request._id.toString(),
      actorId: requesterId,
      type: 'SUBMITTED',
      message: `${requester.name} ${summary}`,
    });

    return detailFor(request, requesterId);
  },

  async listMine(requesterId: string, query: RequestListQuery): Promise<RequestListResponse> {
    const { page, pageSize, status, type, search, sortBy, sortDir } = query;
    const filter: Record<string, unknown> = { requesterId };
    if (status) filter.status = status;
    if (type) filter.type = type;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ reason: rx }, { expenseCategory: rx }, { leaveCategory: rx }];
    }

    const skip = (page - 1) * pageSize;
    const sortField = sortBy === 'raisedAt' ? 'createdAt' : sortBy;
    const [items, total] = await Promise.all([
      RequestModel.find(filter)
        .sort({ [sortField]: sortDir === 'asc' ? 1 : -1, _id: 1 })
        .skip(skip)
        .limit(pageSize),
      RequestModel.countDocuments(filter),
    ]);

    const requester = await UserModel.findById(requesterId).select('name role').lean();
    const requesterPerson: PersonLookup = {
      id: requesterId,
      name: requester?.name ?? 'You',
      role: requester?.role ?? 'EMPLOYEE',
    };
    const people = await peopleFor(items.flatMap((item) => item.steps.map((step) => step.approverId?.toString())));

    return {
      items: items.map((item) => toRequestDto(item, people, requesterPerson)),
      page,
      pageSize,
      total,
    };
  },

  async detailFor(request: RequestDocument, requesterId: string): Promise<RequestDetailDto> {
    return detailFor(request, requesterId);
  },

  /**
   * The requester, or oversight (HR/Admin), may read a request; everyone else
   * gets 404 so the id cannot be probed. HR and Admin are read-only here.
   */
  async getById(id: string, requesterId: string, role?: Role): Promise<RequestDetailDto> {
    const request = await RequestModel.findById(id);
    if (!request) throw AppError.notFound('Request not found');

    const owner = request.requesterId.toString() === requesterId;
    const oversight = role === 'HR' || role === 'ADMIN';
    if (!owner && !oversight) throw AppError.notFound('Request not found');

    return detailFor(request, request.requesterId.toString());
  },

  async withdraw(id: string, requesterId: string): Promise<RequestDetailDto> {
    const request = await loadOwned(id, requesterId);
    if (request.status !== 'PENDING' && request.status !== 'SENT_BACK') {
      throw AppError.conflict('Only a pending or sent-back request can be withdrawn');
    }

    request.status = 'WITHDRAWN';
    request.steps.forEach((step) => {
      if (step.status === 'PENDING' || step.status === 'ESCALATED') {
        step.status = 'SKIPPED';
        step.dueAt = null;
      }
    });
    request.markModified('steps');
    await request.save();

    if (request.type === 'LEAVE' && request.balanceDays) {
      await LeaveBalanceModel.updateOne(
        { userId: requesterId, year: currentYear() },
        { $inc: { pending: -request.balanceDays } },
      );
    }

    const requester = await UserModel.findById(requesterId).select('name').lean();
    await writeAudit({
      requestId: id,
      actorId: requesterId,
      type: 'WITHDRAWN',
      message: `${requester?.name ?? 'You'} withdrew the request`,
    });

    return detailFor(request, requesterId);
  },

  async cancel(id: string, requesterId: string): Promise<RequestDetailDto> {
    const request = await loadOwned(id, requesterId);
    if (request.status !== 'APPROVED') {
      throw AppError.conflict('Only an approved request can be cancelled');
    }
    if (request.type !== 'LEAVE') throw AppError.badRequest('Only leave requests can be cancelled');
    if (request.from <= new Date().toISOString().slice(0, 10)) {
      throw AppError.conflict('This leave has already started and cannot be cancelled');
    }

    request.status = 'CANCELLED';
    await request.save();

    if (request.balanceDays) {
      await LeaveBalanceModel.updateOne(
        { userId: requesterId, year: currentYear() },
        { $inc: { used: -request.balanceDays } },
      );
    }

    const requester = await UserModel.findById(requesterId).select('name').lean();
    await writeAudit({
      requestId: id,
      actorId: requesterId,
      type: 'CANCELLED',
      message: `${requester?.name ?? 'You'} cancelled the approved leave · ${request.balanceDays ?? 0} day(s) returned`,
    });

    return detailFor(request, requesterId);
  },

  async resubmit(id: string, requesterId: string, input: CreateRequestInput): Promise<RequestDetailDto> {
    const request = await loadOwned(id, requesterId);
    if (request.status !== 'SENT_BACK') {
      throw AppError.conflict('Only a sent-back request can be resubmitted');
    }

    const data = normalise(input);
    if (data.type !== request.type) {
      throw AppError.badRequest('The request type cannot change when resubmitting');
    }

    const requester = await requireManager(requesterId);
    if (!requester.managerId) throw AppError.badRequest(NO_MANAGER);

    if (data.type === 'LEAVE') {
      assertNoLeaveOverlap(
        await findOverlappingLeave(requesterId, data.from, data.to, id),
        data.from,
        data.to,
      );

      const balance = await balanceFor(requesterId);
      const held = request.balanceDays ?? 0;
      const available = balance.entitled - balance.used - balance.pending + held;
      if (data.workingDays > available) {
        throw AppError.conflict(
          `Only ${available} leave day${available === 1 ? '' : 's'} left for ${balance.year}`,
          { from: ['Shorten the range or pick unpaid leave'] },
        );
      }
      const delta = data.workingDays - held;
      if (delta !== 0) {
        await LeaveBalanceModel.updateOne(
          { userId: requesterId, year: currentYear() },
          { $inc: { pending: delta } },
        );
      }
    }

    const planned = buildApprovalPath(
      data.type,
      { managerId: requester.managerId.toString(), hrId: await requireHrApprover() },
      { workingDays: data.workingDays, amount: data.amount ?? undefined },
      await workflowSourceFor(data.type),
    );

    const now = new Date();
    request.status = 'PENDING';
    request.from = data.from;
    request.to = data.to;
    request.workingDays = data.workingDays;
    request.reason = data.reason;
    request.leaveCategory = data.leaveCategory;
    request.expenseCategory = data.expenseCategory;
    request.amount = data.amount;
    request.description = data.description;
    request.balanceDays = data.type === 'LEAVE' ? data.workingDays : null;
    request.currentStepIndex = 1;
    request.steps = planned.map((step, position) => ({
      index: step.index,
      role: step.role,
      approverId: step.approverId ? new Types.ObjectId(step.approverId) : null,
      status: 'PENDING' as const,
      actedAt: null,
      comment: null,
      onBehalfOfId: null,
      dueAt: position === 0 ? new Date(now.getTime() + step.timeoutHours * 3_600_000) : null,
      timeoutHours: step.timeoutHours,
    }));
    await request.save();

    await writeAudit({
      requestId: id,
      actorId: requesterId,
      type: 'RESUBMITTED',
      message: `${requester.name} edited and resubmitted · approval restarts at step 1`,
    });

    return detailFor(request, requesterId);
  },

  async balance(requesterId: string): Promise<LeaveBalanceDto> {
    return toBalanceDto(await balanceFor(requesterId));
  },
};
