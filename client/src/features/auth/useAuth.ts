import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { LoginInput, RegisterInput } from '@approveit/shared';
import { setUnauthorizedHandler } from '@/lib/api';
import { tokenStore } from '@/lib/tokenStore';
import { useAuthStore } from '@/stores/auth';
import { authApi, authKeys, meQueryOptions } from './api';

export function useAuth() {
  const { user, isRestoring, setUser, logout: clearAuth } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const me = useQuery({ ...meQueryOptions, enabled: Boolean(tokenStore.get()) });

  useEffect(() => {
    if (me.isSuccess) setUser(me.data);
    if (me.isError) clearAuth();
  }, [me.isSuccess, me.isError, me.data, setUser, clearAuth]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuth();
      queryClient.clear();
      void navigate({ to: '/login', replace: true });
    });
  }, [clearAuth, queryClient, navigate]);

  const logout = () => {
    authApi.logout().catch(() => undefined);
    clearAuth();
    queryClient.clear();
    void navigate({ to: '/login', replace: true });
  };

  return { user, isAuthenticated: Boolean(user), isRestoring: isRestoring && me.isPending, logout };
}

export function useLogin() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  return useMutation({
    mutationFn: (input: LoginInput) => authApi.login(input),
    onSuccess: ({ user }) => {
      setUser(user);
      queryClient.setQueryData(authKeys.me, user);
    },
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  return useMutation({
    mutationFn: (input: RegisterInput) => authApi.register(input),
    onSuccess: ({ user }) => {
      setUser(user);
      queryClient.setQueryData(authKeys.me, user);
    },
  });
}
