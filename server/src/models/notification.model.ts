import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { NOTIFICATION_TYPES, type NotificationType } from '@approveit/shared';

export interface Notification {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  requestId: Types.ObjectId | null;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;

const notificationSchema = new Schema<Notification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true, default: 'SYSTEM' },
    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, default: '', maxlength: 240 },
    requestId: { type: Schema.Types.ObjectId, ref: 'Request', default: null },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const NotificationModel = model<Notification>('Notification', notificationSchema);
