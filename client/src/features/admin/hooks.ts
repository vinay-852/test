import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AllRequestsQuery,
  DecideManagerRequestInput,
  ManagerRequestQuery,
  PathPreviewInput,
  SaveWorkflowInput,
  UpdateUserInput,
  UserListQuery,
} from '@approveit/shared';
import { toastError, toastSuccess } from '@/hooks/useAsyncToast';
import {
  adminApi,
  adminKeys,
  allRequestsQueryOptions,
  managerRequestsQueryOptions,
  reportingTreeQueryOptions,
  usersQueryOptions,
  workflowListQueryOptions,
  workflowQueryOptions,
} from './api';

export const useWorkflows = () => useQuery(workflowListQueryOptions);

export const useWorkflow = (type: string) => useQuery(workflowQueryOptions(type));

export const useUsers = (query: Partial<UserListQuery>) => useQuery(usersQueryOptions(query));

export const useReportingTree = (userId: string | null) => useQuery(reportingTreeQueryOptions(userId));

export const useManagerRequests = (query: Partial<ManagerRequestQuery>) =>
  useQuery(managerRequestsQueryOptions(query));

export const useAllRequests = (query: Partial<AllRequestsQuery>) =>
  useQuery(allRequestsQueryOptions(query));

export function useSaveWorkflow(type: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveWorkflowInput) => adminApi.saveWorkflow(type, input),
    onSuccess: (workflow) => {
      queryClient.setQueryData(adminKeys.workflow(type), workflow);
      void queryClient.invalidateQueries({ queryKey: adminKeys.workflows() });
      toastSuccess(
        'Workflow saved',
        'It applies to requests raised from now on. Requests already in progress keep their chain.',
      );
    },
    onError: (error) => toastError(error, 'Could not save the workflow. Nothing was changed.'),
  });
}

/** Live preview of the chain for a sample request; the server owns the rules. */
export function usePathPreview(input: PathPreviewInput, enabled = true) {
  return useQuery({
    queryKey: adminKeys.preview(input),
    queryFn: () => adminApi.preview(input),
    enabled,
    staleTime: 5_000,
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) => adminApi.updateUser(id, input),
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      toastSuccess(`${user.name} updated`, user.managerName ? `Reports to ${user.managerName}.` : 'No reporting manager.');
    },
    onError: (error) => toastError(error, 'Could not update the user.'),
  });
}

export function useDecideManagerRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: DecideManagerRequestInput }) =>
      adminApi.decideManagerRequest(id, input),
    onSuccess: (request) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'manager-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      toastSuccess(
        request.status === 'APPROVED' ? 'Manager request approved' : 'Manager request rejected',
        request.status === 'APPROVED'
          ? `${request.employee.name} now reports to ${request.requestedManager.name} for new requests.`
          : `${request.employee.name} has been notified.`,
      );
    },
    onError: (error) => toastError(error, 'Could not decide the request.'),
  });
}
