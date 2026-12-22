import { queryOptions } from '@tanstack/react-query';
import type {
  CreateDelegationInput,
  DelegationCandidatesResponse,
  DelegationDto,
  DelegationListResponse,
} from '@approveit/shared';
import { apiFetch } from '@/lib/api';

export const delegationKeys = {
  all: ['delegations'] as const,
  list: ['delegations', 'list'] as const,
  candidates: ['delegations', 'candidates'] as const,
};

export const delegationApi = {
  list: () => apiFetch<DelegationListResponse>('/delegations'),
  candidates: () => apiFetch<DelegationCandidatesResponse>('/delegations/candidates'),
  create: (input: CreateDelegationInput) =>
    apiFetch<DelegationDto>('/delegations', { method: 'POST', body: input }),
  remove: (id: string) => apiFetch<{ id: string }>(`/delegations/${id}`, { method: 'DELETE' }),
};

export const delegationsQueryOptions = queryOptions({
  queryKey: delegationKeys.list,
  queryFn: delegationApi.list,
});

export const delegationCandidatesQueryOptions = queryOptions({
  queryKey: delegationKeys.candidates,
  queryFn: delegationApi.candidates,
  staleTime: 5 * 60_000,
});
