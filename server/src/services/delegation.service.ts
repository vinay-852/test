import type {
  AuditEventType,
  CreateDelegationInput,
  DelegationCandidatesResponse,
  DelegationDto,
  DelegationListResponse,
  DelegationStatus,
  Role,
} from '@approveit/shared';
import type { Types } from 'mongoose';
import { AuditEventModel } from '../models/auditEvent.model.js';
import { DelegationModel } from '../models/delegation.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { NotificationService } from './notification.service.js';

export interface Actor {
  id: string;
  role: Role;
}

const toObjectId = (value: string): Types.ObjectId => value as unknown as Types.ObjectId;

/** Midnight UTC of the day `now` falls in — delegations are stored per day. */
const dayStart = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** `YYYY-MM-DD` → the same calendar day at UTC midnight. */
const toDay = (isoDate: string): Date => new Date(`${isoDate}T00:00:00.000Z`);

const toIsoDate = (date: Date): string => date.toISOString().slice(0, 10);

/** The three statuses are derived from today, never stored. */
export function delegationStatus(from: Date, to: Date, now = new Date()): DelegationStatus {
  const today = dayStart(now);
  if (to < today) return 'ENDED';
  if (from > today) return 'SCHEDULED';
  return 'ACTIVE';
}

/** "Dec 15 – Dec 24" in UTC, matching how the days are stored. */
function windowLabel(from: Date, to: Date): string {
  const format = (date: Date, withMonth: boolean) => {
    const month = date.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
    const day = date.getUTCDate();
    return withMonth ? `${month} ${day}` : `${day}`;
  };
  const sameMonth = from.getUTCFullYear() === to.getUTCFullYear() && from.getUTCMonth() === to.getUTCMonth();
  return `${format(from, true)} – ${format(to, !sameMonth)}`;
}

interface DelegationPerson {
  id: string;
  name: string;
  role: Role;
}

interface PopulatedDelegation {
  _id: Types.ObjectId;
  fromUserId: DelegationPerson | Types.ObjectId;
  toUserId: DelegationPerson | Types.ObjectId;
  from: Date;
  to: Date;
  createdAt: Date;
}

const isPerson = (value: unknown): value is DelegationPerson =>
  typeof value === 'object' && value !== null && 'name' in value && 'role' in value;

const personOf = (
  value: DelegationPerson | Types.ObjectId,
  fallback: string,
): { id: string; name: string; role: Role } =>
  isPerson(value)
    ? { id: String(value.id), name: value.name, role: value.role }
    : { id: String(value), name: fallback, role: 'EMPLOYEE' };

const POPULATE = [
  { path: 'fromUserId', select: 'name role' },
  { path: 'toUserId', select: 'name role' },
];

async function toDto(doc: PopulatedDelegation, now: Date): Promise<DelegationDto> {
  const fromUser = personOf(doc.fromUserId, 'Someone');
  const toUser = personOf(doc.toUserId, 'Someone');
  return {
    id: doc._id.toString(),
    fromUser,
    toUser,
    from: toIsoDate(doc.from),
    to: toIsoDate(doc.to),
    status: delegationStatus(doc.from, doc.to, now),
    usedCount: await decisionsOnBehalf(fromUser.id, toUser.id, doc.from, doc.to),
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Requests the delegate decided for the delegator inside the window. The audit
 * log already records every "on behalf of" decision, so it is the count source.
 */
async function decisionsOnBehalf(
  fromUserId: string,
  toUserId: string,
  from: Date,
  to: Date,
): Promise<number> {
  const windowEnd = new Date(to.getTime() + 86_400_000);
  return AuditEventModel.countDocuments({
    actorId: toObjectId(toUserId),
    onBehalfOfId: toObjectId(fromUserId),
    type: { $in: ['APPROVED', 'REJECTED', 'SENT_BACK'] as AuditEventType[] },
    at: { $gte: from, $lt: windowEnd },
  });
}

/** A delegation running the other way that shares at least one day. */
async function findCircular(
  fromUserId: Types.ObjectId,
  toUserId: Types.ObjectId,
  from: Date,
  to: Date,
) {
  return DelegationModel.findOne({
    fromUserId: toUserId,
    toUserId: fromUserId,
    from: { $lte: to },
    to: { $gte: from },
  }).lean();
}

/** Loads a delegation with both people resolved, shaped for `toDto`. */
async function loadPopulated(id: Types.ObjectId): Promise<PopulatedDelegation> {
  const doc = await DelegationModel.findById(id).populate(POPULATE).lean();
  if (!doc) throw AppError.notFound('That delegation does not exist');
  return doc as unknown as PopulatedDelegation;
}

export const DelegationService = {
  /** Managers and HR a caller may hand their approvals to. */
  async candidates(actor: Actor): Promise<DelegationCandidatesResponse> {
    const docs = await UserModel.find({
      _id: { $ne: toObjectId(actor.id) },
      isActive: true,
      role: { $in: ['MANAGER', 'HR'] },
    })
      .select('name role')
      .sort({ name: 1 })
      .lean();

    return { items: docs.map((doc) => ({ id: doc._id.toString(), name: doc.name, role: doc.role })) };
  },

  async list(actor: Actor, now = new Date()): Promise<DelegationListResponse> {
    const docs = await DelegationModel.find({ fromUserId: toObjectId(actor.id) })
      .populate(POPULATE)
      .lean();

    const items = await Promise.all(
      (docs as unknown as PopulatedDelegation[]).map((doc) => toDto(doc, now)),
    );
    // Live windows first, then scheduled, then past; soonest first inside each.
    const rank: Record<DelegationStatus, number> = { ACTIVE: 0, SCHEDULED: 1, ENDED: 2 };
    items.sort((a, b) => rank[a.status] - rank[b.status] || a.from.localeCompare(b.from));
    return { items };
  },

  async create(actor: Actor, input: CreateDelegationInput, now = new Date()): Promise<DelegationDto> {
    if (input.toUserId === actor.id) {
      throw AppError.badRequest('You cannot delegate to yourself', { toUserId: ['Choose someone else'] });
    }

    const delegate = await UserModel.findOne({ _id: input.toUserId, isActive: true })
      .select('name role')
      .lean();
    if (!delegate) throw AppError.notFound('That person is not available');
    if (delegate.role !== 'MANAGER' && delegate.role !== 'HR') {
      throw AppError.badRequest('Only a Manager or HR user can take a delegation', {
        toUserId: ['Only a Manager or HR user can take a delegation'],
      });
    }

    const from = toDay(input.from);
    const to = toDay(input.to);

    const reverse = await findCircular(toObjectId(actor.id), toObjectId(input.toUserId), from, to);
    if (reverse) {
      throw AppError.conflict(
        `Circular delegation. ${delegate.name} already delegates to you from ${windowLabel(reverse.from, reverse.to)}. Choose another delegate or dates.`,
        {
          reason: 'CIRCULAR',
          personName: delegate.name,
          existingFrom: toIsoDate(reverse.from),
          existingTo: toIsoDate(reverse.to),
        },
      );
    }

    const created = await DelegationModel.create({
      fromUserId: toObjectId(actor.id),
      toUserId: toObjectId(input.toUserId),
      from,
      to,
    });

    const delegator = await UserModel.findById(actor.id).select('name').lean();

    await NotificationService.notify({
      userId: input.toUserId,
      type: 'DELEGATION',
      title: `${delegator?.name ?? 'A colleague'} delegated approvals to you`,
      body: `${windowLabel(from, to)} · their pending items will appear in your inbox`,
    });

    const populated = await loadPopulated(created._id);
    return toDto(populated, now);
  },

  /** Ends a delegation early. Only the delegator may, and only a live one. */
  async remove(actor: Actor, id: string, now = new Date()): Promise<{ id: string }> {
    const doc = await DelegationModel.findById(id);
    if (!doc) throw AppError.notFound('That delegation does not exist');
    if (doc.fromUserId.toString() !== actor.id) {
      throw AppError.forbidden('You can only end your own delegations');
    }
    if (delegationStatus(doc.from, doc.to, now) === 'ENDED') {
      throw AppError.conflict('That delegation has already ended');
    }

    const delegate = await UserModel.findById(doc.toUserId).select('name').lean();
    await DelegationModel.deleteOne({ _id: doc._id });

    await NotificationService.notify({
      userId: doc.toUserId,
      type: 'DELEGATION',
      title: 'Delegation ended',
      body: `Your access to ${windowLabel(doc.from, doc.to)} approvals has stopped`,
    });
    if (delegate) {
      await NotificationService.notify({
        userId: doc.fromUserId,
        type: 'DELEGATION',
        title: 'Delegation ended',
        body: `${delegate.name} no longer acts for you`,
      });
    }

    return { id: doc._id.toString() };
  },
};
