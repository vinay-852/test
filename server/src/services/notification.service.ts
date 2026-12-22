import type { Paginated, NotificationDto, NotificationType, PaginationQuery } from '@approveit/shared';
import { NotificationModel, type NotificationDocument } from '../models/notification.model.js';
import { buildPagination } from '../utils/pagination.js';
import { Types } from 'mongoose';

interface NotifyInput {
  userId: string | Types.ObjectId;
  type: NotificationType;
  title: string;
  body?: string;
  requestId?: string | Types.ObjectId | null;
}

const toNotificationDto = (doc: NotificationDocument): NotificationDto => ({
  id: doc._id.toString(),
  type: doc.type,
  title: doc.title,
  body: doc.body,
  requestId: doc.requestId?.toString() ?? null,
  read: doc.read,
  createdAt: doc.createdAt.toISOString(),
});

export const NotificationService = {
  /** Fire-and-forget safe: a notification never blocks or breaks a decision. */
  async notify(input: NotifyInput): Promise<void> {
    try {
      await NotificationModel.create({
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? '',
        requestId: input.requestId ?? null,
      });
    } catch {
      // Notifications are best-effort; the audit log stays the source of truth.
    }
  },

  async list(
    userId: string,
    query: PaginationQuery,
  ): Promise<Paginated<NotificationDto> & { unreadCount: number }> {
    const filter = { userId };
    const { skip, limit } = buildPagination(query);
    const [docs, total, unreadCount] = await Promise.all([
      NotificationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments({ ...filter, read: false }),
    ]);
    return {
      items: docs.map(toNotificationDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
      unreadCount,
    };
  },

  async markRead(userId: string, id: string): Promise<{ unreadCount: number }> {
    await NotificationModel.updateOne({ _id: new Types.ObjectId(id), userId: new Types.ObjectId(userId) }, { read: true });
    return { unreadCount: await NotificationModel.countDocuments({ userId: new Types.ObjectId(userId), read: false }) };
  },

  async markAllRead(userId: string): Promise<{ unreadCount: number }> {
    await NotificationModel.updateMany({ userId: new Types.ObjectId(userId), read: false }, { read: true });
    return { unreadCount: 0 };
  },
};
