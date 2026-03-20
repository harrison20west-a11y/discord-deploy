import { create } from 'zustand';
import { authApi } from '../lib/api';

interface User {
  id: string;
  email: string;
  username: string;
  role: 'user' | 'admin' | 'owner';
  tier: 'free' | 'hobby' | 'pro' | 'business';
  avatar_url?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: typeof window !== 'undefined' ? localStorage.getItem('bf_token') : null,
  loading: false,

  login: async (email, password) => {
    const res = await authApi.login(email, password);
    localStorage.setItem('bf_token', res.data.token);
    set({ token: res.data.token, user: res.data.user });
  },

  register: async (email, username, password) => {
    const res = await authApi.register(email, username, password);
    localStorage.setItem('bf_token', res.data.token);
    set({ token: res.data.token, user: res.data.user });
  },

  logout: () => {
    localStorage.removeItem('bf_token');
    set({ user: null, token: null });
    window.location.href = '/login';
  },

  loadUser: async () => {
    const token = localStorage.getItem('bf_token');
    if (!token) return;
    set({ loading: true });
    try {
      const res = await authApi.me();
      set({ user: res.data, loading: false });
    } catch {
      localStorage.removeItem('bf_token');
      set({ user: null, token: null, loading: false });
    }
  },
}));
