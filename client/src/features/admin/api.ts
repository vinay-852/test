import { queryOptions } from '@tanstack/react-query';
import type {
  AllRequestsQuery,
  AllRequestsResponse,
  DecideManagerRequestInput,
  ManagerRequestDto,
  ManagerRequestListResponse,
  ManagerRequestQuery,
  PathPreviewInput,
  PathPreviewResponse,
  ReportingTreeResponse,
  SaveWorkflowInput,
  UpdateUserInput,
  UserListItemDto,
  UserListQuery,
  UserListResponse,
  WorkflowDto,
  WorkflowListResponse,
} from '@approveit/shared';
import { apiFetch } from '@/lib/api';

export const adminKeys = {
  all: ['admin'] as const,
  workflows: () => ['admin', 'workflows'] as const,
  workflow: (type: string) => ['admin', 'workflows', type] as const,
  preview: (input: PathPreviewInput) => ['admin', 'workflows', 'preview', input] as const,
  users: (query: Partial<UserListQuery>) => ['admin', 'users', query] as const,
  tree: (userId: string | null) => ['admin', 'users', 'tree', userId] as const,
  managerRequests: (query: Partial<ManagerRequestQuery>) =>
    ['admin', 'manager-requests', query] as const,
  myManagerRequests: () => ['manager-requests', 'mine'] as const,
  allRequests: (query: Partial<AllRequestsQuery>) => ['requests', 'all', query] as const,
};

const toSearch = (query: Record<string, unknown>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value as string | number | boolean));
    }
  }
  const search = params.toString();
  return search ? `?${search}` : '';
};

export const adminApi = {
  workflows: () => apiFetch<WorkflowListResponse>('/admin/workflows'),
  workflow: (type: string) => apiFetch<WorkflowDto>(`/admin/workflows/${type}`),
  saveWorkflow: (type: string, input: SaveWorkflowInput) =>
    apiFetch<WorkflowDto>(`/admin/workflows/${type}`, { method: 'PUT', body: input }),
  preview: (input: PathPreviewInput) =>
    apiFetch<PathPreviewResponse>('/admin/workflows/preview', { method: 'POST', body: input }),

  users: (query: Partial<UserListQuery>) => apiFetch<UserListResponse>(`/admin/users${toSearch(query)}`),
  updateUser: (id: string, input: UpdateUserInput) =>
    apiFetch<UserListItemDto>(`/admin/users/${id}`, { method: 'PATCH', body: input }),
  tree: (userId: string | null) =>
    apiFetch<ReportingTreeResponse>(`/admin/users/tree${userId ? `?userId=${userId}` : ''}`),

  managerRequests: (query: Partial<ManagerRequestQuery>) =>
    apiFetch<ManagerRequestListResponse>(`/admin/manager-requests${toSearch(query)}`),
  decideManagerRequest: (id: string, input: DecideManagerRequestInput) =>
    apiFetch<ManagerRequestDto>(`/admin/manager-requests/${id}/decision`, {
      method: 'POST',
      body: input,
    }),
  myManagerRequests: () => apiFetch<ManagerRequestDto[]>('/manager-requests'),

  allRequests: (query: Partial<AllRequestsQuery>) =>
    apiFetch<AllRequestsResponse>(`/requests/all${toSearch(query)}`),
};

export const workflowListQueryOptions = queryOptions({
  queryKey: adminKeys.workflows(),
  queryFn: adminApi.workflows,
});

export const workflowQueryOptions = (type: string) =>
  queryOptions({
    queryKey: adminKeys.workflow(type),
    queryFn: () => adminApi.workflow(type),
  });

export const usersQueryOptions = (query: Partial<UserListQuery>) =>
  queryOptions({
    queryKey: adminKeys.users(query),
    queryFn: () => adminApi.users(query),
  });

export const reportingTreeQueryOptions = (userId: string | null) =>
  queryOptions({
    queryKey: adminKeys.tree(userId),
    queryFn: () => adminApi.tree(userId),
  });

export const managerRequestsQueryOptions = (query: Partial<ManagerRequestQuery>) =>
  queryOptions({
    queryKey: adminKeys.managerRequests(query),
    queryFn: () => adminApi.managerRequests(query),
  });

export const allRequestsQueryOptions = (query: Partial<AllRequestsQuery>) =>
  queryOptions({
    queryKey: adminKeys.allRequests(query),
    queryFn: () => adminApi.allRequests(query),
  });
