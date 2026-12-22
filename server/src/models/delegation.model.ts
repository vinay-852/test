import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

/**
 * A delegation hands one approver's authority to another for a date window.
 * Owned by the approvals milestone because the inbox has to resolve it to
 * decide who may act on a step.
 */
export interface Delegation {
  fromUserId: Types.ObjectId;
  toUserId: Types.ObjectId;
  startsAt: Date;
  endsAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DelegationDocument = HydratedDocument<Delegation>;

const delegationSchema = new Schema<Delegation>(
  {
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
delegationSchema.index({ toUserId: 1, startsAt: 1, endsAt: 1 });

export const DelegationModel = model<Delegation>('Delegation', delegationSchema);
