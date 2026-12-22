import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

/**
 * A delegation hands one approver's authority to another for a date window.
 * `from` and `to` are inclusive calendar days stored at UTC midnight; the
 * delegate may act on anything whose current step falls inside them.
 *
 * Status (ACTIVE / SCHEDULED / ENDED) is never stored — it is computed from
 * today so a stale document can never claim to be live.
 */
export interface Delegation {
  fromUserId: Types.ObjectId;
  toUserId: Types.ObjectId;
  /** First day the delegate may act, inclusive. */
  from: Date;
  /** Last day the delegate may act, inclusive. */
  to: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type DelegationDocument = HydratedDocument<Delegation>;

const delegationSchema = new Schema<Delegation>(
  {
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

// The inbox resolves "who may act for whom" by pair; the list filters by owner.
delegationSchema.index({ fromUserId: 1, toUserId: 1 });
delegationSchema.index({ toUserId: 1, from: 1, to: 1 });

export const DelegationModel = model<Delegation>('Delegation', delegationSchema);
