import { create } from 'zustand';
import type { User, LoginData, RegisterData } from '../types';
import { api } from '../services/api';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  
  login: (data: LoginData) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  initialize: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  isInitialized: false,
  error: null,

  login: async (data: LoginData) => {
    set({ isLoading: true, error: null });
    try {
      await api.login(data);
      
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      set({
        user: null,
        error: error instanceof Error ? error.message : '登录失败',
        isLoading: false,
        isInitialized: true,
      });
      throw error;
    }
  },

  register: async (data: RegisterData) => {
    set({ isLoading: true, error: null });
    try {
      await api.register(data);
      
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      set({
        user: null,
        error: error instanceof Error ? error.message : '注册失败',
        isLoading: false,
        isInitialized: true,
      });
      throw error;
    }
  },

  logout: () => {
    api.logout();
    set({
      user: null,
      error: null,
    });
  },

  initialize: async () => {
    const { isInitialized } = get();
    if (isInitialized) {
      return;
    }

    const token = api.getToken();
    
    if (!token) {
      set({ isInitialized: true });
      return;
    }

    set({ isLoading: true });
    
    try {
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      console.warn('Failed to initialize auth:', error);
      set({
        user: null,
        isLoading: false,
        isInitialized: true,
      });
    }
  },

  clearError: () => {
    set({ error: null });
  },
}));
