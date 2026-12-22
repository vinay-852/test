import { queryOptions } from '@tanstack/react-query';
import type { NotificationListResponse } from '@approveit/shared';
import { apiFetch } from '@/lib/api';

export const notificationKeys = {
  list: ['notifications'] as const,
};

export const notificationApi = {
  list: () => apiFetch<NotificationListResponse>('/notifications?page=1&pageSize=20'),
  read: (id: string) =>
    apiFetch<{ unreadCount: number }>(`/notifications/${id}/read`, { method: 'POST' }),
  readAll: () => apiFetch<{ unreadCount: number }>('/notifications/read-all', { method: 'POST' }),
};

export const notificationsQueryOptions = queryOptions({
  queryKey: notificationKeys.list,
  queryFn: notificationApi.list,
  refetchInterval: 60_000,
});
