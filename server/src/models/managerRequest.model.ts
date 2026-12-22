import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { MANAGER_REQUEST_STATUSES, type ManagerRequestStatus } from '@approveit/shared';

/**
 * An employee asking to be assigned a different reporting manager. An Admin
 * approves or rejects it; approving rewrites `User.managerId` for new requests
 * only — requests already in progress keep their current approver.
 */
export interface ManagerRequest {
  employeeId: Types.ObjectId;
  /** The reporting line at the time the request was raised. */
  currentManagerId: Types.ObjectId | null;
  requestedManagerId: Types.ObjectId;
  reason: string;
  status: ManagerRequestStatus;
  decidedBy: Types.ObjectId | null;
  decidedAt: Date | null;
  decisionComment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ManagerRequestDocument = HydratedDocument<ManagerRequest>;

const managerRequestSchema = new Schema<ManagerRequest>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    currentManagerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    requestedManagerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true, trim: true, maxlength: 250 },
    status: {
      type: String,
      enum: MANAGER_REQUEST_STATUSES,
      default: 'PENDING',
      required: true,
      index: true,
    },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionComment: { type: String, default: null, maxlength: 300 },
  },
  { timestamps: true, versionKey: false },
);

managerRequestSchema.index({ employeeId: 1, status: 1 });
managerRequestSchema.index({ createdAt: -1 });

export const ManagerRequestModel = model<ManagerRequest>('ManagerRequest', managerRequestSchema);
