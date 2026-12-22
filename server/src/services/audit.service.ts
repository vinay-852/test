import type {
  AuditEventDto,
  AuditListResponse,
  AuditQuery,
  AuditTimelineResponse,
} from '@approveit/shared';
import { Types } from 'mongoose';
import { AuditEventModel, type AuditEventDocument } from '../models/auditEvent.model.js';
import { buildPagination } from '../utils/pagination.js';

const POPULATE = [
  { path: 'actorId', select: 'name role' },
  { path: 'onBehalfOfId', select: 'name' },
];

const toAuditDto = (doc: AuditEventDocument): AuditEventDto => {
  const actor = doc.actorId as unknown as
    | { _id: { toString(): string }; name: string; role: string }
    | null;
  const onBehalfOf = doc.onBehalfOfId as unknown as { name: string } | null;
  return {
    id: doc._id.toString(),
    requestId: doc.requestId.toString(),
    type: doc.type,
    actor: actor ? { id: actor._id.toString(), name: actor.name } : null,
    message: doc.message,
    at: doc.at.toISOString(),
    onBehalfOf: onBehalfOf?.name ?? null,
  };
};

export const AuditService = {
  async list(query: AuditQuery): Promise<AuditListResponse> {
    const filter: Record<string, unknown> = {};
    if (query.requestId) filter.requestId = query.requestId;
    if (query.actorId) filter.actorId = query.actorId;
    if (query.action) filter.type = query.action;
    if (query.from || query.to) {
      filter.at = {
        ...(query.from ? { $gte: new Date(query.from) } : {}),
        ...(query.to ? { $lte: new Date(query.to) } : {}),
      };
    }

    const { skip, limit } = buildPagination(query);
    const [docs, total] = await Promise.all([
      AuditEventModel.find(filter).populate(POPULATE).sort({ at: -1 }).skip(skip).limit(limit),
      AuditEventModel.countDocuments(filter),
    ]);

    const needle = query.search?.toLowerCase();
    const items = docs
      .map(toAuditDto)
      .filter((item) => !needle || item.message.toLowerCase().includes(needle));

    return { items, page: query.page, pageSize: query.pageSize, total };
  },

  async timeline(requestId: string): Promise<AuditTimelineResponse> {
    const docs = await AuditEventModel.find({ requestId: new Types.ObjectId(requestId) })
      .populate(POPULATE)
      .sort({ at: 1 });
    return { requestId, items: docs.map(toAuditDto) };
  },
};
