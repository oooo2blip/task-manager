import { create } from 'zustand';
import type { Task, TaskCreate, TaskUpdate, TaskFilter, SubTaskBase, Priority } from '../types';
import { api } from '../services/api';

const FILTER_STORAGE_KEY = 'task_manager_filter';

const loadStoredFilter = (): TaskFilter => {
  try {
    const stored = localStorage.getItem(FILTER_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // ignore parse errors
  }
  return {};
};

const saveFilterToStorage = (filter: TaskFilter) => {
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filter));
  } catch {
    // ignore storage errors
  }
};

interface TaskState {
  tasks: Task[];
  currentTask: Task | null;
  isLoading: boolean;
  error: string | null;
  filter: TaskFilter;
  
  setFilter: (filter: TaskFilter) => void;
  clearFilter: () => void;
  fetchTasks: () => Promise<void>;
  fetchTask: (taskId: number) => Promise<void>;
  createTask: (data: TaskCreate) => Promise<Task>;
  updateTask: (taskId: number, data: TaskUpdate) => Promise<Task>;
  deleteTask: (taskId: number) => Promise<void>;
  generateSubtasks: (description: string) => Promise<SubTaskBase[]>;
  suggestPriority: (title: string, description?: string) => Promise<{ priority: Priority; reason: string }>;
  reorderTasks: (items: { task_id: number; order_index: number }[]) => Promise<void>;
  clearError: () => void;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  currentTask: null,
  isLoading: false,
  error: null,
  filter: loadStoredFilter(),

  setFilter: (filter: TaskFilter) => {
    saveFilterToStorage(filter);
    set({ filter });
    get().fetchTasks();
  },

  clearFilter: () => {
    const emptyFilter = {};
    saveFilterToStorage(emptyFilter);
    set({ filter: emptyFilter });
    get().fetchTasks();
  },

  fetchTasks: async () => {
    set({ isLoading: true, error: null });
    try {
      const tasks = await api.getTasks(get().filter);
      set({ tasks, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '获取任务列表失败',
        isLoading: false,
      });
    }
  },

  fetchTask: async (taskId: number) => {
    set({ isLoading: true, error: null });
    try {
      const task = await api.getTask(taskId);
      set({ currentTask: task, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '获取任务失败',
        isLoading: false,
      });
    }
  },

  createTask: async (data: TaskCreate) => {
    set({ isLoading: true, error: null });
    try {
      const task = await api.createTask(data);
      const tasks = await api.getTasks(get().filter);
      set({ tasks, isLoading: false });
      return task;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '创建任务失败',
        isLoading: false,
      });
      throw error;
    }
  },

  updateTask: async (taskId: number, data: TaskUpdate) => {
    set({ isLoading: true, error: null });
    try {
      const task = await api.updateTask(taskId, data);
      const tasks = await api.getTasks(get().filter);
      set({ tasks, isLoading: false });
      return task;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '更新任务失败',
        isLoading: false,
      });
      throw error;
    }
  },

  deleteTask: async (taskId: number) => {
    set({ isLoading: true, error: null });
    try {
      await api.deleteTask(taskId);
      const tasks = await api.getTasks(get().filter);
      set({ tasks, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '删除任务失败',
        isLoading: false,
      });
      throw error;
    }
  },

  generateSubtasks: async (description: string) => {
    set({ isLoading: true, error: null });
    try {
      const subtasks = await api.generateSubtasks(description);
      set({ isLoading: false });
      return subtasks;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '生成子任务失败',
        isLoading: false,
      });
      throw error;
    }
  },

  suggestPriority: async (title: string, description?: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.suggestPriority(title, description);
      set({ isLoading: false });
      return response;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '获取优先级建议失败',
        isLoading: false,
      });
      throw error;
    }
  },

  reorderTasks: async (items: { task_id: number; order_index: number }[]) => {
    set({ isLoading: true, error: null });
    try {
      await api.reorderTasks(items);
      const tasks = await api.getTasks(get().filter);
      set({ tasks, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '重新排序失败',
        isLoading: false,
      });
      throw error;
    }
  },

  clearError: () => {
    set({ error: null });
  },
}));
