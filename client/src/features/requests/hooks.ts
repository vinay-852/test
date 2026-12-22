import { useMutation, useQuery, useQueryClient, useSuspenseQuery, type QueryClient } from '@tanstack/react-query';
import type { CreateRequestInput, RequestListQuery } from '@approveit/shared';
import { toastError, toastSuccess } from '@/hooks/useAsyncToast';
import {
  leaveBalanceQueryOptions,
  requestDetailQueryOptions,
  requestKeys,
  requestListQueryOptions,
  requestsApi,
} from './api';

export const useRequestList = (query: Partial<RequestListQuery>) => useQuery(requestListQueryOptions(query));

export const useRequestDetail = (id: string) => useSuspenseQuery(requestDetailQueryOptions(id));

export const useLeaveBalance = () => useQuery(leaveBalanceQueryOptions);

function invalidate(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: requestKeys.all });
}

export function useCreateRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRequestInput) => requestsApi.create(input),
    onSuccess: (request) => {
      queryClient.setQueryData(requestKeys.detail(request.id), request);
      invalidate(queryClient);
      toastSuccess('Request submitted', `It is now with step 1 of ${request.currentStep.total}.`);
    },
    onError: (error) => toastError(error, 'Could not submit the request. Nothing was changed.'),
  });
}

export function useWithdrawRequest(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestsApi.withdraw(id),
    onSuccess: (request) => {
      queryClient.setQueryData(requestKeys.detail(id), request);
      invalidate(queryClient);
      toastSuccess('Request withdrawn', 'Your approvers will no longer see it.');
    },
    onError: (error) => toastError(error, 'Could not withdraw the request.'),
  });
}

export function useCancelRequest(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestsApi.cancel(id),
    onSuccess: (request) => {
      queryClient.setQueryData(requestKeys.detail(id), request);
      invalidate(queryClient);
      toastSuccess('Leave cancelled', 'The days are back in your balance.');
    },
    onError: (error) => toastError(error, 'Could not cancel the leave.'),
  });
}

export function useResubmitRequest(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRequestInput) => requestsApi.resubmit(id, input),
    onSuccess: (request) => {
      queryClient.setQueryData(requestKeys.detail(id), request);
      invalidate(queryClient);
      toastSuccess('Request resubmitted', 'Approval restarts at step 1.');
    },
    onError: (error) => toastError(error, 'Could not resubmit the request.'),
  });
}
