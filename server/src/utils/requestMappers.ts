import type { AuditEventDto, RequestApprover, RequestDetailDto, RequestDto } from '@approveit/shared';
import type { AuditEventDocument } from '../models/auditEvent.model.js';
import type { Request, RequestDocument, RequestStep } from '../models/request.model.js';
import { todayIso } from './workingDays.js';

export interface PersonLookup {
  id: string;
  name: string;
  role: string;
}

/** Stored roles are upper case; the wire uses "Manager" / "HR" labels. */
const roleLabel = (role: string) => (role === 'HR' ? 'HR' : role.charAt(0) + role.slice(1).toLowerCase());

const dayWord = (days: number) => `${days} day${days === 1 ? '' : 's'}`;

function currentStepOf(request: Request): RequestStep | undefined {
  return request.steps.find((step) => step.index === request.currentStepIndex);
}

export function balanceImpactOf(request: Request): string {
  const days = request.balanceDays ?? request.workingDays;
  switch (request.type) {
    case 'LEAVE':
      if (request.status === 'PENDING' || request.status === 'SENT_BACK') {
        return `${dayWord(days)} held while pending · deducted on approval`;
      }
      if (request.status === 'APPROVED') return `${dayWord(days)} deducted from your balance`;
      if (request.status === 'CANCELLED') return `${dayWord(days)} returned to your balance`;
      if (request.status === 'WITHDRAWN') return `${dayWord(days)} released · balance unchanged`;
      return 'Balance unchanged';
    case 'WFH':
      return 'Does not use leave balance';
    case 'EXPENSE':
      return request.status === 'APPROVED' ? 'Reimbursed after approval' : 'No leave balance involved';
  }
}

/** Request DTO for the requester's own list and detail views. */
export function toRequestDto(
  request: RequestDocument,
  people: Map<string, PersonLookup>,
  requester: PersonLookup,
): RequestDto {
  const current = currentStepOf(request);
  const approverOf = (id: string | null | undefined): RequestApprover | null => {
    if (!id) return null;
    const person = people.get(id.toString());
    return person ? { id: person.id, name: person.name, role: roleLabel(person.role) } : null;
  };

  return {
    id: request._id.toString(),
    type: request.type,
    status: request.status,
    requester: { id: requester.id, name: requester.name },
    category:
      request.type === 'LEAVE'
        ? (request.leaveCategory ?? null)
        : request.type === 'EXPENSE'
          ? (request.expenseCategory ?? null)
          : null,
    dates: { from: request.from, to: request.to, workingDays: request.workingDays },
    amount: request.amount,
    reason: request.type === 'EXPENSE' ? (request.description ?? request.reason) : request.reason,
    currentStep: {
      index: request.currentStepIndex,
      total: Math.max(request.steps.length, 1),
      approver: approverOf(current?.approverId?.toString()),
      dueAt: current?.dueAt ? current.dueAt.toISOString() : null,
      timeoutHours: current?.timeoutHours ?? 24,
    },
    steps: request.steps.map((step) => ({
      index: step.index,
      role: step.role,
      approver: approverOf(step.approverId?.toString()),
      status: step.status,
      actedAt: step.actedAt ? step.actedAt.toISOString() : null,
      comment: step.comment,
      onBehalfOf: step.onBehalfOfId ? (people.get(step.onBehalfOfId.toString())?.name ?? null) : null,
      timeoutHours: step.timeoutHours,
      dueAt: step.dueAt?.toISOString() ?? null,
    })),
    balanceImpact: balanceImpactOf(request),
    raisedAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    canWithdraw: request.status === 'PENDING' || request.status === 'SENT_BACK',
    // Filled in by the service: cancelling needs the clock, not just the document.
    canCancel: false,
    canEdit: request.status === 'SENT_BACK',
  };
}

export function toAuditEventDto(
  event: AuditEventDocument,
  people: Map<string, PersonLookup>,
): AuditEventDto {
  const actor = event.actorId ? people.get(event.actorId.toString()) : undefined;
  return {
    id: event._id.toString(),
    requestId: event.requestId.toString(),
    type: event.type,
    actor: actor ? { id: actor.id, name: actor.name } : null,
    message: event.message,
    at: event.at.toISOString(),
    onBehalfOf: event.onBehalfOfId?.toString() ?? null,
  };
}

export function toRequestDetailDto(request: RequestDto, history: AuditEventDto[]): RequestDetailDto {
  return { ...request, history };
}

/** A request document with its requester and every step approver populated. */
export interface PopulatedRequest extends Omit<RequestDocument, 'requesterId' | 'steps'> {
  requesterId: { _id: { toString(): string }; name: string };
  steps: {
    index: number;
    role: 'MANAGER' | 'HR';
    approverId: { _id: { toString(): string }; name: string; role: string } | null;
    status: RequestStep['status'];
    actedAt: Date | null;
    comment: string | null;
    onBehalfOfId: { _id: { toString(): string }; name: string } | null;
    dueAt: Date | null;
    timeoutHours: number;
  }[];
}

/** Request DTO for populated documents (approver views, inbox, decisions). */
export function toPopulatedRequestDto(doc: PopulatedRequest): RequestDto {
  const steps = [...doc.steps].sort((a, b) => a.index - b.index);
  const current = steps.find((step) => step.index === doc.currentStepIndex) ?? steps[0];

  return {
    id: doc._id.toString(),
    type: doc.type,
    status: doc.status,
    requester: { id: doc.requesterId._id.toString(), name: doc.requesterId.name },
    category: doc.leaveCategory ?? doc.expenseCategory ?? null,
    dates: { from: doc.from, to: doc.to, workingDays: doc.workingDays },
    amount: doc.amount ?? null,
    reason: doc.reason,
    currentStep: {
      index: doc.currentStepIndex,
      total: steps.length,
      approver: current?.approverId
        ? {
            id: current.approverId._id.toString(),
            name: current.approverId.name,
            role: current.approverId.role as RequestApprover['role'],
          }
        : null,
      dueAt: current?.dueAt?.toISOString() ?? null,
      timeoutHours: current?.timeoutHours ?? 24,
    },
    steps: steps.map((step) => ({
      index: step.index,
      role: step.role,
      approver: step.approverId
        ? {
            id: step.approverId._id.toString(),
            name: step.approverId.name,
            role: step.approverId.role as RequestApprover['role'],
          }
        : null,
      status: step.status,
      actedAt: step.actedAt?.toISOString() ?? null,
      comment: step.comment ?? null,
      onBehalfOf: step.onBehalfOfId?.name ?? null,
      timeoutHours: step.timeoutHours,
      dueAt: step.dueAt?.toISOString() ?? null,
    })),
    balanceImpact: balanceImpactOf(doc as unknown as Request),
    raisedAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    canWithdraw: doc.status === 'PENDING' || doc.status === 'SENT_BACK',
    canCancel: doc.status === 'APPROVED' && doc.type === 'LEAVE' && doc.from > todayIso(),
    canEdit: doc.status === 'SENT_BACK',
  };
}

/** Optimistic-concurrency counter: the millisecond the document last changed. */
export const toRequestVersion = (doc: Pick<Request, 'updatedAt'>): number => doc.updatedAt.getTime();
