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

const getStoredToken = (): string | null => {
  return localStorage.getItem('token');
};

const setStoredToken = (token: string | null) => {
  if (token) {
    localStorage.setItem('token', token);
  } else {
    localStorage.removeItem('token');
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  isInitialized: false,
  error: null,

  login: async (data: LoginData) => {
    set({ isLoading: true, error: null });
    try {
      const tokenResponse = await api.login(data);
      const token = tokenResponse.access_token;
      
      setStoredToken(token);
      api.setToken(token);
      
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      setStoredToken(null);
      api.setToken(null);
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
      
      const tokenResponse = await api.login({
        username: data.username,
        password: data.password,
      });
      const token = tokenResponse.access_token;
      
      setStoredToken(token);
      api.setToken(token);
      
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      setStoredToken(null);
      api.setToken(null);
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
    setStoredToken(null);
    api.setToken(null);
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

    const token = getStoredToken();
    
    if (!token) {
      set({ isInitialized: true });
      return;
    }

    set({ isLoading: true });
    api.setToken(token);
    
    try {
      const user = await api.getCurrentUser();
      set({
        user,
        isLoading: false,
        isInitialized: true,
      });
    } catch {
      setStoredToken(null);
      api.setToken(null);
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
