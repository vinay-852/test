import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import {
  LEAVE_CATEGORIES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  type LeaveCategory,
  type RequestStatus,
  type RequestType,
  type StepStatus,
} from '@approveit/shared';

export type ApproverRole = 'MANAGER' | 'HR';

export interface RequestStep {
  index: number;
  role: ApproverRole;
  approverId: Types.ObjectId | null;
  status: StepStatus;
  actedAt: Date | null;
  comment: string | null;
  onBehalfOfId: Types.ObjectId | null;
  dueAt: Date | null;
  timeoutHours: number;
}

export interface Request {
  type: RequestType;
  status: RequestStatus;
  requesterId: Types.ObjectId;
  managerId: Types.ObjectId | null;
  leaveCategory: LeaveCategory | null;
  expenseCategory: string | null;
  amount: number | null;
  description: string | null;
  reason: string;
  from: string;
  to: string;
  workingDays: number;
  steps: RequestStep[];
  currentStepIndex: number;
  balanceDays: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RequestDocument = HydratedDocument<Request>;

const stepSchema = new Schema<RequestStep>(
  {
    index: { type: Number, required: true, min: 1 },
    role: { type: String, enum: ['MANAGER', 'HR'], required: true },
    approverId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'SENT_BACK', 'SKIPPED', 'ESCALATED'],
      default: 'PENDING',
    },
    actedAt: { type: Date, default: null },
    comment: { type: String, default: null },
    onBehalfOfId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    dueAt: { type: Date, default: null },
    timeoutHours: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const requestSchema = new Schema<Request>(
  {
    type: { type: String, enum: REQUEST_TYPES, required: true },
    status: { type: String, enum: REQUEST_STATUSES, default: 'PENDING', required: true },
    requesterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    leaveCategory: { type: String, enum: [...LEAVE_CATEGORIES, null], default: null },
    expenseCategory: { type: String, default: null, maxlength: 40 },
    amount: { type: Number, default: null, min: 0 },
    description: { type: String, default: null, maxlength: 250 },
    reason: { type: String, required: true, maxlength: 250 },
    from: { type: String, required: true },
    to: { type: String, required: true },
    workingDays: { type: Number, required: true, min: 0 },
    steps: { type: [stepSchema], default: [] },
    currentStepIndex: { type: Number, default: 1, min: 1 },
    balanceDays: { type: Number, default: null, min: 0 },
  },
  { timestamps: true, versionKey: false },
);

requestSchema.index({ requesterId: 1, createdAt: -1 });
requestSchema.index({ status: 1 });

export const RequestModel = model<Request>('Request', requestSchema);
