import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import {
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
  MAX_WORKFLOW_STEPS,
  REQUEST_TYPES,
  type ConditionField,
  type ConditionOperator,
  type RequestType,
} from '@approveit/shared';
import type { ApproverRole } from './request.model.js';

export interface WorkflowCondition {
  field: ConditionField;
  operator: ConditionOperator;
  value: number;
}

export interface WorkflowStep {
  index: number;
  role: ApproverRole;
  timeoutHours: number;
  /** `null` means the step always runs. */
  condition: WorkflowCondition | null;
}

/** Exactly one workflow per request type; `type` is unique. */
export interface Workflow {
  type: RequestType;
  name: string;
  active: boolean;
  steps: WorkflowStep[];
  /** Who saved it last, for the audit trail. */
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkflowDocument = HydratedDocument<Workflow>;

const conditionSchema = new Schema<WorkflowCondition>(
  {
    field: { type: String, enum: CONDITION_FIELDS, required: true },
    operator: { type: String, enum: CONDITION_OPERATORS, required: true },
    value: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const stepSchema = new Schema<WorkflowStep>(
  {
    index: { type: Number, required: true, min: 1, max: MAX_WORKFLOW_STEPS },
    role: { type: String, enum: ['MANAGER', 'HR'], required: true },
    timeoutHours: { type: Number, required: true, min: 1, max: 168 },
    condition: { type: conditionSchema, default: null },
  },
  { _id: false },
);

const workflowSchema = new Schema<Workflow>(
  {
    type: { type: String, enum: REQUEST_TYPES, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    active: { type: Boolean, default: true },
    steps: { type: [stepSchema], default: [] },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

export const WorkflowModel = model<Workflow>('Workflow', workflowSchema);
