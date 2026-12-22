import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { ANNUAL_LEAVE_DAYS } from '@approveit/shared';

export interface LeaveBalance {
  userId: Types.ObjectId;
  year: number;
  entitled: number;
  used: number;
  pending: number;
}

export type LeaveBalanceDocument = HydratedDocument<LeaveBalance>;

const leaveBalanceSchema = new Schema<LeaveBalance>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    year: { type: Number, required: true },
    entitled: { type: Number, default: ANNUAL_LEAVE_DAYS, min: 0 },
    used: { type: Number, default: 0, min: 0 },
    pending: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, versionKey: false },
);

leaveBalanceSchema.index({ userId: 1, year: 1 }, { unique: true });

export const LeaveBalanceModel = model<LeaveBalance>('LeaveBalance', leaveBalanceSchema);
