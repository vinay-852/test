import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationApi, notificationKeys, notificationsQueryOptions } from './api';

export const useNotifications = () => useQuery(notificationsQueryOptions);

const invalidate = (queryClient: ReturnType<typeof useQueryClient>) => () =>
  queryClient.invalidateQueries({ queryKey: notificationKeys.list });

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: notificationApi.read, onSettled: invalidate(queryClient) });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: notificationApi.readAll, onSettled: invalidate(queryClient) });
}
