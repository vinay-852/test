import type { AllRequestsQuery, AllRequestsResponse } from '@approveit/shared';
import { RequestModel } from '../models/request.model.js';
import { UserModel } from '../models/user.model.js';
import { buildPagination } from '../utils/pagination.js';
import { toRequestDto, type PersonLookup } from '../utils/requestMappers.js';

const escapeRx = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const startOfDay = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const endOfDay = (value: string): Date => new Date(`${value}T23:59:59.999Z`);

/**
 * Every request across the organisation, for HR and Admin (FR-24). Filters
 * combine freely; the rows are the same DTO the requester list uses, so a row
 * opens the same detail page.
 */
export const OversightService = {
  async allRequests(query: AllRequestsQuery): Promise<AllRequestsResponse> {
    const filter: Record<string, unknown> = {};
    if (query.type) filter.type = query.type;
    if (query.status) filter.status = query.status;
    if (query.requesterId) filter.requesterId = query.requesterId;
    if (query.from || query.to) {
      filter.createdAt = {
        ...(query.from ? { $gte: startOfDay(query.from) } : {}),
        ...(query.to ? { $lte: endOfDay(query.to) } : {}),
      };
    }

    if (query.search) {
      const rx = new RegExp(escapeRx(query.search), 'i');
      const matching = await UserModel.find({ $or: [{ name: rx }, { email: rx }] })
        .select('_id')
        .lean();
      const ids = matching.map((user) => user._id);
      filter.$or = [
        { reason: rx },
        { description: rx },
        { expenseCategory: rx },
        { requesterId: { $in: ids } },
      ];
    }

    const { skip, limit } = buildPagination(query);
    const [docs, total] = await Promise.all([
      RequestModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit),
      RequestModel.countDocuments(filter),
    ]);

    const requesterIds = [...new Set(docs.map((doc) => doc.requesterId.toString()))];
    const approverIds = docs.flatMap((doc) => doc.steps.map((step) => step.approverId?.toString()));
    const peopleIds = [
      ...new Set([...requesterIds, ...approverIds.filter((id): id is string => Boolean(id))]),
    ];

    const people = peopleIds.length
      ? await UserModel.find({ _id: { $in: peopleIds } })
          .select('name role')
          .lean()
      : [];

    const lookup = new Map<string, PersonLookup>(
      people.map((person) => [
        person._id.toString(),
        { id: person._id.toString(), name: person.name, role: person.role as string },
      ]),
    );

    return {
      items: docs.map((doc) => {
        const requesterId = doc.requesterId.toString();
        const requester = lookup.get(requesterId) ?? {
          id: requesterId,
          name: 'Unknown',
          role: 'EMPLOYEE',
        };
        return toRequestDto(doc, lookup, requester);
      }),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  },
};
