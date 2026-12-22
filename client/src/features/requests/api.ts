import { queryOptions } from '@tanstack/react-query';
import type {
  CreateRequestInput,
  LeaveBalanceDto,
  RequestDetailDto,
  RequestListQuery,
  RequestListResponse,
} from '@approveit/shared';
import { apiFetch } from '@/lib/api';

export const requestKeys = {
  all: ['requests'] as const,
  list: (query: Partial<RequestListQuery>) => ['requests', 'list', query] as const,
  detail: (id: string) => ['requests', 'detail', id] as const,
  balance: ['requests', 'balance'] as const,
};

const toSearch = (query: Partial<RequestListQuery>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `?${search}` : '';
};

export const requestsApi = {
  list: (query: Partial<RequestListQuery>) => apiFetch<RequestListResponse>(`/requests${toSearch(query)}`),
  detail: (id: string) => apiFetch<RequestDetailDto>(`/requests/${id}`),
  balance: () => apiFetch<LeaveBalanceDto>('/requests/balance'),
  create: (input: CreateRequestInput) => apiFetch<RequestDetailDto>('/requests', { method: 'POST', body: input }),
  withdraw: (id: string) => apiFetch<RequestDetailDto>(`/requests/${id}/withdraw`, { method: 'POST' }),
  cancel: (id: string) => apiFetch<RequestDetailDto>(`/requests/${id}/cancel`, { method: 'POST' }),
  resubmit: (id: string, input: CreateRequestInput) =>
    apiFetch<RequestDetailDto>(`/requests/${id}/resubmit`, { method: 'PATCH', body: input }),
};

export const requestListQueryOptions = (query: Partial<RequestListQuery>) =>
  queryOptions({
    queryKey: requestKeys.list(query),
    queryFn: () => requestsApi.list(query),
  });

export const requestDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: requestKeys.detail(id),
    queryFn: () => requestsApi.detail(id),
  });

export const leaveBalanceQueryOptions = queryOptions({
  queryKey: requestKeys.balance,
  queryFn: requestsApi.balance,
  staleTime: 60_000,
});
