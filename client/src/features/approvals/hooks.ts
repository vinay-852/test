import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DecisionInput, InboxQuery } from '@approveit/shared';
import { ApiClientError } from '@/lib/api';
import { approvalApi, approvalKeys, approverViewQueryOptions, inboxQueryOptions } from './api';

export const useInbox = (query: InboxQuery) => useQuery(inboxQueryOptions(query));

export const useApproverView = (id: string) => useQuery(approverViewQueryOptions(id));

export interface ConflictInfo {
  currentStepIndex: number;
  status: string;
  actedBy: string | null;
  actedAt: string | null;
}

/** Pulls the 409 details out of an ApiClientError, if this was a conflict. */
export const conflictFrom = (error: unknown): ConflictInfo | null => {
  if (!(error instanceof ApiClientError) || error.status !== 409) return null;
  const details = error.details as Partial<ConflictInfo> | undefined;
  return {
    currentStepIndex: details?.currentStepIndex ?? 0,
    status: details?.status ?? 'PENDING',
    actedBy: details?.actedBy ?? null,
    actedAt: details?.actedAt ?? null,
  };
};

export function useDecision(requestId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DecisionInput) => approvalApi.decide(requestId, input),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: approvalKeys.approverView(requestId) }),
        queryClient.invalidateQueries({ queryKey: ['inbox'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
    },
  });
}
