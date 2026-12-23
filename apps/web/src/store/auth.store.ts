import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUserDto } from '@hrms/shared';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUserDto | null;
  setSession: (accessToken: string, refreshToken: string, user: AuthUserDto) => void;
  setUser: (user: AuthUserDto) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: (accessToken, refreshToken, user) =>
        set({ accessToken, refreshToken, user }),
      setUser: (user) => set({ user }),
      clearSession: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    {
      name: 'hrms-auth',
    },
  ),
);
