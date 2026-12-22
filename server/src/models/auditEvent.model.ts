import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { AUDIT_EVENT_TYPES, type AuditEventType } from '@approveit/shared';

export interface AuditEvent {
  requestId: Types.ObjectId;
  actorId: Types.ObjectId | null;
  type: AuditEventType;
  message: string;
  at: Date;
  onBehalfOfId: Types.ObjectId | null;
}

export type AuditEventDocument = HydratedDocument<AuditEvent>;

const auditEventSchema = new Schema<AuditEvent>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: 'Request', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: AUDIT_EVENT_TYPES, required: true },
    message: { type: String, required: true },
    at: { type: Date, default: () => new Date(), required: true },
    onBehalfOfId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { versionKey: false },
);

auditEventSchema.index({ requestId: 1, at: 1 });

export const AuditEventModel = model<AuditEvent>('AuditEvent', auditEventSchema);
