'use client';

import { create } from 'zustand';
import { apiFetch, setCsrfToken } from '@/lib/api';
import { SellerDTO, UserDTO } from '@/lib/types';

interface AuthState {
  user: UserDTO | null;
  seller: SellerDTO | null;
  initialized: boolean;
  loading: boolean;
  setSession: (user: UserDTO | null, seller?: SellerDTO | null, csrfToken?: string) => void;
  bootstrap: () => Promise<void>;
  logout: (allDevices?: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  seller: null,
  initialized: false,
  loading: false,

  setSession: (user, seller = null, csrfToken) => {
    if (csrfToken) setCsrfToken(csrfToken);
    set({ user, seller, initialized: true });
  },

  bootstrap: async () => {
    set({ loading: true });
    try {
      const res = await apiFetch<{ user: UserDTO; seller: SellerDTO | null }>('/auth/me');
      set({ user: res.data.user, seller: res.data.seller, initialized: true, loading: false });
    } catch {
      set({ user: null, seller: null, initialized: true, loading: false });
    }
  },

  logout: async (allDevices = false) => {
    try {
      await apiFetch(allDevices ? '/auth/logout-all' : '/auth/logout', { method: 'POST' });
    } catch {
      // clear client state regardless
    }
    setCsrfToken(null);
    set({ user: null, seller: null });
  },
}));
