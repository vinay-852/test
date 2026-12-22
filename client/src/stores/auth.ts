import { create } from 'zustand';
import type { UserDto } from '@approveit/shared';
import { tokenStore } from '@/lib/tokenStore';

interface AuthState {
  user: UserDto | null;
  isRestoring: boolean;
  setUser: (user: UserDto | null) => void;
  setRestoring: (restoring: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isRestoring: Boolean(tokenStore.get()),
  setUser: (user) => set({ user, isRestoring: false }),
  setRestoring: (isRestoring) => set({ isRestoring }),
  logout: () => {
    tokenStore.clear();
    set({ user: null, isRestoring: false });
  },
}));
