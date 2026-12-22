import type {
  ApproverViewResponse,
  AuditEventType,
  DecisionInput,
  InboxCounts,
  InboxItem,
  InboxQuery,
  InboxResponse,
  RequesterContextDto,
  Role,
} from '@approveit/shared';
import { Types } from 'mongoose';
import { AuditEventModel } from '../models/auditEvent.model.js';
import { DelegationModel } from '../models/delegation.model.js';
import { LeaveBalanceModel } from '../models/leaveBalance.model.js';
import { RequestModel, type RequestDocument } from '../models/request.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { buildPagination } from '../utils/pagination.js';
import {
  toPopulatedRequestDto,
  toRequestVersion,
  type PopulatedRequest,
} from '../utils/requestMappers.js';
import { NotificationService } from './notification.service.js';

export interface Actor {
  id: string;
  role: Role;
}

const POPULATE = [
  { path: 'requesterId', select: 'name' },
  { path: 'steps.approverId', select: 'name role' },
  { path: 'steps.onBehalfOfId', select: 'name' },
];

const isOversight = (role: Role) => role === 'HR' || role === 'ADMIN';

const toObjectId = (value: string): Types.ObjectId => new Types.ObjectId(value);

/** Midnight UTC of the day `now` falls in — the unit delegations are stored in. */
const dayStart = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** Delegations that are live right now for a given delegate. */
async function activeDelegationsFor(userId: string, now = new Date()) {
  const today = dayStart(now);
  return DelegationModel.find({
    toUserId: toObjectId(userId),
    from: { $lte: today },
    to: { $gte: today },
  }).lean();
}

/** Who may act on the current step: the assigned approver, or a live delegate. */
async function resolveAuthority(
  request: RequestDocument,
  actor: Actor,
): Promise<{ canAct: boolean; onBehalfOfId: Types.ObjectId | null }> {
  const step = request.steps.find((s) => s.index === request.currentStepIndex);
  if (!step?.approverId) return { canAct: false, onBehalfOfId: null };
  // `approverId` may be a populated user document, so compare the id inside it.
  const approverRef = step.approverId as unknown as { _id?: Types.ObjectId };
  const approverId = approverRef._id ?? step.approverId;
  if (approverId.toString() === actor.id) return { canAct: true, onBehalfOfId: null };

  const today = dayStart(new Date());
  const delegate = await DelegationModel.exists({
    fromUserId: approverId,
    toUserId: toObjectId(actor.id),
    from: { $lte: today },
    to: { $gte: today },
  });
  return delegate ? { canAct: true, onBehalfOfId: approverId } : { canAct: false, onBehalfOfId: null };
}

interface AuditInput {
  requestId: Types.ObjectId;
  actorId: Types.ObjectId | null;
  type: AuditEventType;
  message: string;
  onBehalfOfId?: Types.ObjectId | null;
}

async function audit(input: AuditInput): Promise<void> {
  await AuditEventModel.create({ ...input, at: new Date(), onBehalfOfId: input.onBehalfOfId ?? null });
}

/** Moves held days into spent days, exactly once, on final approval. */
async function settleLeave(request: RequestDocument, direction: 'spend' | 'release'): Promise<void> {
  if (request.type !== 'LEAVE' || !request.balanceDays) return;
  const days = request.balanceDays;
  const year = new Date(request.createdAt).getFullYear();
  const balance = await LeaveBalanceModel.findOne({ userId: request.requesterId, year });
  if (!balance) return;

  if (direction === 'spend') {
    balance.pending = Math.max(0, balance.pending - days);
    balance.used += days;
  } else {
    balance.pending = Math.max(0, balance.pending - days);
  }
  await balance.save();
}

const populatedName = (ref: unknown): string | null =>
  ref && typeof ref === 'object' && 'name' in ref ? String((ref as { name: unknown }).name) : null;

const stepLabel = (step: { index: number; role: string }): string =>
  `Step ${step.index} · ${step.role === 'HR' ? 'HR' : 'Reporting manager'}`;

const requestLabel = (request: RequestDocument): string => {
  const kind = request.type === 'LEAVE' ? 'Leave' : request.type === 'WFH' ? 'WFH' : 'Expense';
  return `${kind} ${request.from} → ${request.to}`;
};

interface DelegationRef {
  fromUserId: Types.ObjectId;
  toUserId: Types.ObjectId;
}

function toInboxItem(
  doc: PopulatedRequest,
  viewerId: string,
  delegatedFrom: DelegationRef[],
): InboxItem | null {
  const step = doc.steps.find((s) => s.index === doc.currentStepIndex);
  if (!step) return null;
  const approver = step.approverId;
  const approverId = approver?._id.toString();
  const covering = delegatedFrom.find((d) => d.fromUserId.toString() === approverId);
  const mine = approverId === viewerId;

  return {
    ...toPopulatedRequestDto(doc),
    stepIndex: step.index,
    onBehalfOf: covering && !mine && approver && approverId ? { id: approverId, name: approver.name } : null,
    dueAt: step.dueAt?.toISOString() ?? null,
    timeoutHours: step.timeoutHours,
    version: toRequestVersion(doc),
  };
}

async function buildRequesterContext(request: RequestDocument): Promise<RequesterContextDto> {
  const year = new Date().getFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));

  const [balance, approvedThisYear, rejectedThisYear, teammates] = await Promise.all([
    LeaveBalanceModel.findOne({ userId: request.requesterId, year }).lean(),
    RequestModel.countDocuments({
      requesterId: request.requesterId,
      type: 'LEAVE',
      status: 'APPROVED',
      createdAt: { $gte: yearStart },
    }),
    RequestModel.countDocuments({
      requesterId: request.requesterId,
      status: 'REJECTED',
      createdAt: { $gte: yearStart },
    }),
    request.managerId
      ? UserModel.find({ managerId: request.managerId, _id: { $ne: request.requesterId } })
          .select('name')
          .lean()
      : Promise.resolve([] as { _id: Types.ObjectId; name: string }[]),
  ]);

  const teammateIds = teammates.map((t) => t._id);
  const overlaps = teammateIds.length
    ? await RequestModel.find({
        requesterId: { $in: teammateIds },
        type: 'LEAVE',
        status: { $in: ['PENDING', 'APPROVED'] },
        _id: { $ne: request._id },
        from: { $lte: request.to },
        to: { $gte: request.from },
      })
        .populate({ path: 'requesterId', select: 'name' })
        .lean()
    : [];

  const teamLeaveConflicts = overlaps.map((other) => ({
    name: populatedName(other.requesterId) ?? 'A teammate',
    from: other.from,
    to: other.to,
  }));

  const available = (balance?.entitled ?? 0) - (balance?.used ?? 0) - (balance?.pending ?? 0);

  return {
    availableLeaveDays: Math.max(0, Math.round(available * 10) / 10),
    approvedThisYear,
    rejectedThisYear,
    teamLeaveConflicts,
  };
}

export const ApprovalService = {
  async getInbox(actor: Actor, query: InboxQuery): Promise<InboxResponse> {
    const now = new Date();
    const delegatedFrom = await activeDelegationsFor(actor.id, now);
    const delegatorIds = delegatedFrom.map((d) => d.fromUserId);

    // A request counts only for the step it is waiting on. `$expr` compares that step's
    // index with `currentStepIndex`, so a later approver does not see it early.
    // The current step is the `currentStepIndex`-th entry (1-based). `$expr` runs at the
    // top level and checks that step's approver, so a later approver never sees it early.
    const stepOf = (approverId: Types.ObjectId | { $in: Types.ObjectId[] }) => {
      const candidates = '$in' in approverId ? approverId.$in : [approverId];
      return {
        $expr: {
          $let: {
            vars: { step: { $arrayElemAt: ['$steps', { $subtract: ['$currentStepIndex', 1] }] } },
            in: { $in: ['$$step.approverId', candidates] },
          },
        },
      };
    };
    const [waiting, delegated, decided] = await Promise.all([
      RequestModel.countDocuments({
        status: 'PENDING',
        $expr: {
          $let: {
            vars: { step: { $arrayElemAt: ['$steps', { $subtract: ['$currentStepIndex', 1] }] } },
            in: { $eq: ['$$step.approverId', toObjectId(actor.id)] },
          },
        },
      } as never),
      delegatorIds.length
        ? RequestModel.countDocuments({
            status: 'PENDING',
            ...stepOf({ $in: delegatorIds }),
          } as never)
        : 0,
      RequestModel.countDocuments({
        status: { $ne: 'PENDING' },
        ...stepOf(toObjectId(actor.id)),
      } as never),
    ]);

    const filter: Record<string, unknown> = {};
    if (query.tab === 'decided') {
      filter.status = { $ne: 'PENDING' };
      Object.assign(filter, stepOf(toObjectId(actor.id)));
    } else if (query.tab === 'delegated') {
      filter.status = 'PENDING';
      Object.assign(filter, stepOf({ $in: delegatorIds }));
    } else {
      filter.status = 'PENDING';
      Object.assign(filter, stepOf(toObjectId(actor.id)));
    }
    if (query.type) filter.type = query.type;

    const { skip, limit } = buildPagination(query);
    const sort = query.sort === 'newest' ? { createdAt: -1 as const } : { createdAt: 1 as const };

    const [docs, total] = await Promise.all([
      RequestModel.find(filter).populate(POPULATE).sort(sort).skip(skip).limit(limit),
      RequestModel.countDocuments(filter),
    ]);

    let items = docs
      .map((doc) => toInboxItem(doc as unknown as PopulatedRequest, actor.id, delegatedFrom))
      .filter((item): item is InboxItem => item !== null);

    if (query.search) {
      const needle = query.search.toLowerCase();
      items = items.filter((item) => item.requester.name.toLowerCase().includes(needle));
    }

    const over24h = items.filter(
      (item) => now.getTime() - new Date(item.raisedAt).getTime() > 24 * 3_600_000,
    ).length;

    const counts: InboxCounts = { waiting, delegated, decided, over24h };
    return { items, page: query.page, pageSize: query.pageSize, total, counts };
  },

  async getApproverView(actor: Actor, requestId: string): Promise<ApproverViewResponse> {
    const request = await RequestModel.findById(requestId).populate(POPULATE);
    if (!request) throw AppError.notFound('That request does not exist');

    const { canAct, onBehalfOfId } = await resolveAuthority(request, actor);
    if (!canAct && !isOversight(actor.role)) {
      throw AppError.forbidden('This request is not waiting on you');
    }

    const step = request.steps.find((s) => s.index === request.currentStepIndex);

    return {
      request: toPopulatedRequestDto(request as unknown as PopulatedRequest),
      context: await buildRequesterContext(request),
      dueAt: step?.dueAt?.toISOString() ?? null,
      timeoutHours: step?.timeoutHours ?? 24,
      onBehalfOf: onBehalfOfId
        ? { id: onBehalfOfId.toString(), name: populatedName(step?.approverId) ?? 'your delegate' }
        : null,
      version: toRequestVersion(request),
    };
  },

  async buildRequesterContext(request: RequestDocument): Promise<RequesterContextDto> {
    return buildRequesterContext(request);
  },

  async decide(actor: Actor, requestId: string, input: DecisionInput) {
    const request = await RequestModel.findById(requestId).populate(POPULATE);
    if (!request) throw AppError.notFound('That request does not exist');

    // Optimistic concurrency: the caller echoes the version it rendered.
    const current = toRequestVersion(request);
    if (input.version !== current) {
      const step = request.steps.find((s) => s.index === request.currentStepIndex);
      throw AppError.conflict('This request was just updated', {
        currentStepIndex: request.currentStepIndex,
        status: request.status,
        actedBy: populatedName(step?.approverId),
        actedAt: step?.actedAt?.toISOString() ?? null,
      });
    }

    if (request.status !== 'PENDING') {
      throw AppError.conflict('This request was just updated', {
        currentStepIndex: request.currentStepIndex,
        status: request.status,
        actedBy: null,
        actedAt: null,
      });
    }

    const { canAct, onBehalfOfId } = await resolveAuthority(request, actor);
    if (!canAct) throw AppError.forbidden('This request is not waiting on you');

    const step = request.steps.find((s) => s.index === request.currentStepIndex);
    if (!step) throw AppError.conflict('This request has no current step');

    const actorId = toObjectId(actor.id);
    const now = new Date();
    const requesterName = populatedName(request.requesterId) ?? 'The requester';
    const label = requestLabel(request);

    if (input.action === 'APPROVE') {
      step.status = 'APPROVED';
      step.actedAt = now;
      step.comment = input.comment ?? null;
      step.onBehalfOfId = onBehalfOfId;

      const isLast = request.currentStepIndex >= request.steps.length;
      const passedLabel = stepLabel(step);
      if (isLast) {
        request.status = 'APPROVED';
      } else {
        request.currentStepIndex += 1;
        const next = request.steps.find((s) => s.index === request.currentStepIndex);
        if (next) next.dueAt = new Date(now.getTime() + next.timeoutHours * 3_600_000);
      }
      await request.save();

      // Only move held days into spent days once the status is safely stored.
      if (isLast) await settleLeave(request, 'spend');

      await audit({
        requestId: request._id,
        actorId,
        type: 'APPROVED',
        message: isLast
          ? `approved the request · ${passedLabel} and the chain is complete`
          : `approved the request · ${passedLabel} → Step ${request.currentStepIndex}`,
        onBehalfOfId,
      });

      if (isLast) {
        await NotificationService.notify({
          userId: request.requesterId,
          type: 'DECISION',
          title: 'Your request was approved',
          body: label,
          requestId: request._id,
        });
      } else {
        const next = request.steps.find((s) => s.index === request.currentStepIndex);
        if (next?.approverId) {
          await NotificationService.notify({
            userId: next.approverId,
            type: 'REQUEST',
            title: 'A request is waiting for you',
            body: `${requesterName} · ${label}`,
            requestId: request._id,
          });
        }
        await NotificationService.notify({
          userId: request.requesterId,
          type: 'DECISION',
          title: 'Your request moved on',
          body: `${passedLabel} approved · now with ${next?.role === 'HR' ? 'HR' : 'your manager'}`,
          requestId: request._id,
        });
      }
    }

    if (input.action === 'REJECT' || input.action === 'SEND_BACK') {
      const isReject = input.action === 'REJECT';
      step.status = isReject ? 'REJECTED' : 'SENT_BACK';
      step.actedAt = now;
      step.comment = input.comment ?? null;
      step.onBehalfOfId = onBehalfOfId;
      request.status = isReject ? 'REJECTED' : 'SENT_BACK';

      await request.save();
      await settleLeave(request, 'release');

      await audit({
        requestId: request._id,
        actorId,
        type: isReject ? 'REJECTED' : 'SENT_BACK',
        message: isReject ? 'rejected the request' : 'sent the request back',
        onBehalfOfId,
      });

      await NotificationService.notify({
        userId: request.requesterId,
        type: 'DECISION',
        title: isReject ? 'Your request was rejected' : 'Your request was sent back',
        body: input.comment ?? label,
        requestId: request._id,
      });
    }

    const fresh = await RequestModel.findById(request._id).populate(POPULATE);
    return toPopulatedRequestDto(fresh as unknown as PopulatedRequest);
  },

  /**
   * Moves every request whose current step is overdue to the next approver
   * (or to HR when it was the last step) exactly once.
   */
  async escalateOverdue(now = new Date()): Promise<number> {
    const overdue = await RequestModel.find({
      status: 'PENDING',
      steps: { $elemMatch: { status: 'PENDING', dueAt: { $lt: now } } },
    }).populate(POPULATE);

    let moved = 0;
    for (const request of overdue) {
      const step = request.steps.find((s) => s.index === request.currentStepIndex);
      if (!step || step.status !== 'PENDING' || !step.dueAt || step.dueAt >= now) continue;

      const fromName = populatedName(step.approverId) ?? 'the approver';
      const timeoutHours = step.timeoutHours;
      const stepIndex = step.index;

      // Claim the step first so two workers cannot both escalate it.
      const claimed = await RequestModel.updateOne(
        {
          _id: request._id,
          currentStepIndex: stepIndex,
          steps: { $elemMatch: { index: stepIndex, status: 'PENDING' } },
        },
        { $set: { 'steps.$.status': 'ESCALATED', 'steps.$.actedAt': now } },
      );
      if (claimed.modifiedCount === 0) continue;

      const isLast = request.currentStepIndex >= request.steps.length;
      let toName = 'HR';
      if (isLast) {
        const hr = await UserModel.findOne({ role: 'HR', isActive: true }).select('name').lean();
        toName = hr?.name ?? 'HR';
        await RequestModel.updateOne({ _id: request._id }, { $set: { status: 'ESCALATED' } });
      } else {
        const nextIndex = request.currentStepIndex + 1;
        const next = request.steps.find((s) => s.index === nextIndex);
        const nextDueAt = next ? new Date(now.getTime() + next.timeoutHours * 3_600_000) : null;
        toName = populatedName(next?.approverId) ?? 'HR';

        const update: Record<string, unknown> = { currentStepIndex: nextIndex };
        if (next && nextDueAt) update[`steps.${request.steps.indexOf(next)}.dueAt`] = nextDueAt;
        await RequestModel.updateOne({ _id: request._id }, { $set: update });

        if (next?.approverId) {
          await NotificationService.notify({
            userId: next.approverId,
            type: 'REQUEST',
            title: 'A request was escalated to you',
            body: `${fromName} did not act in time`,
            requestId: request._id,
          });
        }
      }

      await audit({
        requestId: request._id,
        actorId: null,
        type: 'ESCALATED',
        message: `escalated to ${toName} after ${timeoutHours} h without action from ${fromName}`,
      });

      await NotificationService.notify({
        userId: request.requesterId,
        type: 'SYSTEM',
        title: 'Your request was escalated',
        body: `${fromName} did not act in time · now with ${toName}`,
        requestId: request._id,
      });
      moved += 1;
    }
    return moved;
  },
};
