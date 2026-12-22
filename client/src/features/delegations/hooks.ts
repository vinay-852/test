import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateDelegationInput, DelegationConflictDetails } from '@approveit/shared';
import { toastError, toastSuccess } from '@/hooks/useAsyncToast';
import { ApiClientError } from '@/lib/api';
import {
  delegationApi,
  delegationCandidatesQueryOptions,
  delegationKeys,
  delegationsQueryOptions,
} from './api';
import { delegationWindow } from './format';

export const useDelegations = () => useQuery(delegationsQueryOptions);

export const useDelegationCandidates = () => useQuery(delegationCandidatesQueryOptions);

/** The 409 payload that explains a circular delegation, if this was one. */
export const circularFrom = (error: unknown): DelegationConflictDetails | null => {
  if (!(error instanceof ApiClientError) || error.status !== 409) return null;
  const details = error.details as Partial<DelegationConflictDetails> | undefined;
  if (!details || details.reason !== 'CIRCULAR') return null;
  return {
    reason: 'CIRCULAR',
    personName: details.personName ?? null,
    existingFrom: details.existingFrom ?? null,
    existingTo: details.existingTo ?? null,
  };
};

export function useCreateDelegation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDelegationInput) => delegationApi.create(input),
    onSuccess: (delegation) => {
      void queryClient.invalidateQueries({ queryKey: delegationKeys.all });
      toastSuccess(
        'Delegation created',
        `${delegation.toUser.name} acts for you ${delegationWindow(delegation.from, delegation.to)}.`,
      );
    },
    // The dialog renders the circular error inline, so only other failures toast.
    onError: (error) => {
      if (circularFrom(error)) return;
      toastError(error, 'Could not create the delegation.');
    },
  });
}

export function useEndDelegation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => delegationApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: delegationKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['inbox'] });
      toastSuccess('Delegation ended', 'The delegate stops seeing your items now.');
    },
    onError: (error) => toastError(error, 'Could not end the delegation.'),
  });
}
