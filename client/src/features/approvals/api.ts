import { queryOptions } from '@tanstack/react-query';
import type {
  ApproverViewResponse,
  DecisionInput,
  InboxQuery,
  InboxResponse,
  RequestDto,
} from '@approveit/shared';
import { apiFetch } from '@/lib/api';

export const approvalKeys = {
  inbox: (query: InboxQuery) => ['inbox', query] as const,
  approverView: (id: string) => ['request', id, 'approver'] as const,
};

const search = (query: InboxQuery) => {
  const params = new URLSearchParams();
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  params.set('tab', query.tab);
  params.set('sort', query.sort);
  if (query.type) params.set('type', query.type);
  if (query.search) params.set('search', query.search);
  return params.toString();
};

export const approvalApi = {
  inbox: (query: InboxQuery) => apiFetch<InboxResponse>(`/inbox?${search(query)}`),
  approverView: (id: string) => apiFetch<ApproverViewResponse>(`/requests/${id}/approver-view`),
  decide: (id: string, input: DecisionInput) =>
    apiFetch<RequestDto>(`/requests/${id}/decision`, { method: 'POST', body: input }),
};

export const inboxQueryOptions = (query: InboxQuery) =>
  queryOptions({
    queryKey: approvalKeys.inbox(query),
    queryFn: () => approvalApi.inbox(query),
  });

export const approverViewQueryOptions = (id: string) =>
  queryOptions({
    queryKey: approvalKeys.approverView(id),
    queryFn: () => approvalApi.approverView(id),
  });
