import { z } from 'zod';
import { ROLES } from '../constants/roles.js';
import { objectId } from './common.js';

/** Delegations carry a status derived from today's date, never stored. */
export const DELEGATION_STATUSES = ['ACTIVE', 'SCHEDULED', 'ENDED'] as const;
export type DelegationStatus = (typeof DELEGATION_STATUSES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date');

export const delegationPerson = z.object({
  id: objectId,
  name: z.string(),
  role: z.enum(ROLES),
});

export const delegationDto = z.object({
  id: objectId,
  fromUser: delegationPerson,
  toUser: delegationPerson,
  from: isoDate,
  to: isoDate,
  status: z.enum(DELEGATION_STATUSES),
  /** Requests the delegate decided while the window was live. */
  usedCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export const delegationListResponse = z.object({
  items: z.array(delegationDto),
});

/** Managers and HR can be delegated to; the server excludes the caller. */
export const delegationCandidate = z.object({
  id: objectId,
  name: z.string(),
  role: z.enum(ROLES),
});

export const delegationCandidatesResponse = z.object({
  items: z.array(delegationCandidate),
});

/**
 * A delegation window. `to` is inclusive and cannot be before `from`; both are
 * plain calendar dates so the delegate's access starts at local midnight.
 */
export const createDelegationSchema = z
  .object({
    toUserId: objectId,
    from: isoDate,
    to: isoDate,
  })
  .refine((value) => value.to >= value.from, {
    message: 'The end date cannot be before the start date',
    path: ['to'],
  });

/** What a 409 on create carries so the dialog can explain the clash. */
export const delegationConflictDetails = z.object({
  reason: z.enum(['SELF', 'CIRCULAR']),
  /** The person whose delegation clashes, when the clash is circular. */
  personName: z.string().nullable(),
  /** The window that already exists, in words, when the clash is circular. */
  existingFrom: isoDate.nullable(),
  existingTo: isoDate.nullable(),
});

export type DelegationPerson = z.infer<typeof delegationPerson>;
export type DelegationDto = z.infer<typeof delegationDto>;
export type DelegationListResponse = z.infer<typeof delegationListResponse>;
export type DelegationCandidate = z.infer<typeof delegationCandidate>;
export type DelegationCandidatesResponse = z.infer<typeof delegationCandidatesResponse>;
export type CreateDelegationInput = z.infer<typeof createDelegationSchema>;
export type DelegationConflictDetails = z.infer<typeof delegationConflictDetails>;
