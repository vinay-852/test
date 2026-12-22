import { queryOptions } from '@tanstack/react-query';
import type { LoginInput, LoginResponse, RegisterInput, UserDto } from '@approveit/shared';
import { apiFetch } from '@/lib/api';
import { tokenStore } from '@/lib/tokenStore';

export const authKeys = {
  me: ['auth', 'me'] as const,
};

export const authApi = {
  login: async (input: LoginInput) => {
    const result = await apiFetch<LoginResponse>('/auth/login', { method: 'POST', body: input });
    tokenStore.set(result.token);
    return result;
  },
  register: async ({ confirmPassword: _confirm, ...input }: RegisterInput) => {
    const result = await apiFetch<LoginResponse>('/auth/register', {
      method: 'POST',
      body: { ...input, confirmPassword: _confirm },
    });
    tokenStore.set(result.token);
    return result;
  },
  me: () => apiFetch<UserDto>('/auth/me'),
  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
};

export const meQueryOptions = queryOptions({
  queryKey: authKeys.me,
  queryFn: authApi.me,
  enabled: Boolean(tokenStore.get()),
  retry: false,
  staleTime: 5 * 60_000,
});
