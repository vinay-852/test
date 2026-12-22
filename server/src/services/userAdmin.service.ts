import type {
  ReportingNodeDto,
  ReportingTreeResponse,
  UpdateUserInput,
  UserListItemDto,
  UserListQuery,
  UserListResponse,
} from '@approveit/shared';
import { APPROVER_ROLES } from '@approveit/shared';
import type { Types } from 'mongoose';
import { LeaveBalanceModel } from '../models/leaveBalance.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { buildPagination } from '../utils/pagination.js';

const escapeRx = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const currentYear = () => new Date().getFullYear();

/** Only Managers and HR may be someone's reporting manager. */
export const canManage = (role: string): boolean =>
  (APPROVER_ROLES as readonly string[]).includes(role);

/**
 * Walks the manager chain from `userId` upwards. Returns the ids visited, so a
 * candidate that already appears in the chain would close a loop.
 */
async function chainFrom(userId: string): Promise<Set<string>> {
  const seen = new Set<string>();
  let current: string | null = userId;

  while (current && !seen.has(current)) {
    seen.add(current);
    const user: { managerId: Types.ObjectId | null } | null = await UserModel.findById(current)
      .select('managerId')
      .lean();
    current = user?.managerId ? user.managerId.toString() : null;
  }

  return seen;
}

/** True when making `candidateId` the manager of `userId` would close a loop. */
export async function wouldLoop(userId: string, candidateId: string): Promise<boolean> {
  if (userId === candidateId) return true;
  // Walk up from the candidate: if the chain reaches the user, the edge closes a loop.
  const chain = await chainFrom(candidateId);
  return chain.has(userId);
}

interface LeanUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: UserListItemDto['role'];
  managerId: Types.ObjectId | null;
  isActive: boolean;
  createdAt: Date;
}

function toListItem(
  user: LeanUser,
  managers: Map<string, string>,
  balances: Map<string, { entitled: number; used: number }>,
): UserListItemDto {
  const balance = balances.get(user._id.toString());
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    managerId: user.managerId?.toString() ?? null,
    managerName: user.managerId ? (managers.get(user.managerId.toString()) ?? null) : null,
    leaveEntitled: balance?.entitled ?? null,
    leaveUsed: balance?.used ?? null,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

async function decorate(users: LeanUser[]): Promise<UserListItemDto[]> {
  const managerIds = [
    ...new Set(users.map((user) => user.managerId?.toString()).filter((id): id is string => Boolean(id))),
  ];
  const userIds = users.map((user) => user._id);

  const [managers, balances] = await Promise.all([
    managerIds.length
      ? UserModel.find({ _id: { $in: managerIds } })
          .select('name')
          .lean()
      : Promise.resolve([] as { _id: Types.ObjectId; name: string }[]),
    userIds.length
      ? LeaveBalanceModel.find({ userId: { $in: userIds }, year: currentYear() })
          .select('userId entitled used')
          .lean()
      : Promise.resolve([] as { userId: Types.ObjectId; entitled: number; used: number }[]),
  ]);

  const managerNames = new Map(managers.map((manager) => [manager._id.toString(), manager.name]));
  const balanceByUser = new Map(
    balances.map((balance) => [
      balance.userId.toString(),
      { entitled: balance.entitled, used: balance.used },
    ]),
  );

  return users.map((user) => toListItem(user, managerNames, balanceByUser));
}

export const UserAdminService = {
  async list(query: UserListQuery): Promise<UserListResponse> {
    const filter: Record<string, unknown> = {};
    if (query.role) filter.role = query.role;
    if (query.search) {
      const rx = new RegExp(escapeRx(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }

    const { skip, limit } = buildPagination(query);
    const [users, total] = await Promise.all([
      UserModel.find(filter).sort({ name: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      UserModel.countDocuments(filter),
    ]);

    return {
      items: await decorate(users as unknown as LeanUser[]),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  },

  async update(id: string, input: UpdateUserInput): Promise<UserListItemDto> {
    const user = await UserModel.findById(id);
    if (!user) throw AppError.notFound('That user does not exist');

    // Compare as strings: the id arrives as a plain string from the client.
    const managerId = input.managerId ? input.managerId.toString() : null;
    const currentManagerId = user.managerId ? user.managerId.toString() : null;
    const managerChanged = managerId !== currentManagerId;

    if (managerId && managerChanged) {
      if (managerId === id) {
        throw AppError.badRequest('A user cannot be their own manager', {
          managerId: ['Choose somebody else'],
        });
      }

      const manager = await UserModel.findOne({ _id: managerId, isActive: true }).select('role').lean();
      if (!manager) throw AppError.badRequest('That manager does not exist', { managerId: ['Pick another'] });
      if (!canManage(manager.role)) {
        throw AppError.badRequest('Only a Manager or HR can be a reporting manager', {
          managerId: ['Choose a Manager or HR'],
        });
      }
      if (await wouldLoop(id, managerId)) {
        throw AppError.badRequest('That would create a reporting loop', {
          managerId: ['Choose somebody above them in the hierarchy'],
        });
      }
    }

    user.role = input.role;
    user.managerId = managerId ? (managerId as unknown as Types.ObjectId) : null;
    await user.save();

    const year = currentYear();
    await LeaveBalanceModel.findOneAndUpdate(
      { userId: user._id, year },
      { $set: { entitled: input.leaveEntitled } },
      { upsert: true, setDefaultsOnInsert: true },
    );

    const [dto] = await decorate([user.toObject() as unknown as LeanUser]);
    if (!dto) throw AppError.badRequest('Could not update the user');
    return dto;
  },

  /**
   * The reporting hierarchy, flattened with depth so the picker can indent it.
   * `userId` marks the person being edited: their own row and everybody below
   * them are flagged `wouldLoop` and disabled in the picker.
   */
  async tree(userId?: string): Promise<ReportingTreeResponse> {
    const users = (await UserModel.find({ isActive: true })
      .select('name role managerId')
      .sort({ name: 1 })
      .lean()) as unknown as LeanUser[];

    const byId = new Map(users.map((user) => [user._id.toString(), user]));
    const childrenOf = new Map<string | null, LeanUser[]>();
    for (const user of users) {
      const parent = user.managerId?.toString() ?? null;
      const bucket = childrenOf.get(parent) ?? [];
      bucket.push(user);
      childrenOf.set(parent, bucket);
    }

    // Everybody at or below `userId` would close a loop, and so would they.
    const below = new Set<string>();
    if (userId) {
      const stack = [...(childrenOf.get(userId) ?? [])].map((user) => user._id.toString());
      while (stack.length > 0) {
        const next = stack.pop();
        if (!next || below.has(next)) continue;
        below.add(next);
        for (const child of childrenOf.get(next) ?? []) stack.push(child._id.toString());
      }
    }

    const items: ReportingNodeDto[] = [];
    const visited = new Set<string>();

    const walk = (parentId: string | null, depth: number) => {
      const children = [...(childrenOf.get(parentId) ?? [])].sort((a, b) => a.name.localeCompare(b.name));
      for (const child of children) {
        const childId = child._id.toString();
        if (visited.has(childId)) continue;
        visited.add(childId);
        const isSelf = childId === userId;
        items.push({
          id: childId,
          name: child.name,
          role: child.role,
          managerId: child.managerId?.toString() ?? null,
          depth,
          wouldLoop: isSelf || below.has(childId),
          canManage: canManage(child.role),
          isSelf,
        });
        walk(childId, depth + 1);
      }
    };

    // Roots are people without a manager, or whose manager is inactive.
    const roots = users.filter((user) => {
      const managerId = user.managerId?.toString();
      return !managerId || !byId.has(managerId);
    });
    walk(null, 0);
    for (const root of roots) {
      const rootId = root._id.toString();
      if (visited.has(rootId)) continue;
      visited.add(rootId);
      items.push({
        id: rootId,
        name: root.name,
        role: root.role,
        managerId: null,
        depth: 0,
        wouldLoop: rootId === userId || below.has(rootId),
        canManage: canManage(root.role),
        isSelf: rootId === userId,
      });
      walk(rootId, 1);
    }

    return { userId: userId ?? null, items };
  },
};
