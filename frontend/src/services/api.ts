import type {
  User,
  Task,
  TaskCreate,
  TaskUpdate,
  LoginData,
  RegisterData,
  Token,
  AISubTaskResponse,
  AIPriorityResponse,
  TaskFilter,
  SubTaskBase
} from '../types';

const API_BASE = '/api';

class ApiService {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }

  getToken(): string | null {
    if (this.token) {
      return this.token;
    }
    const stored = localStorage.getItem('token');
    if (stored) {
      this.token = stored;
      return stored;
    }
    return null;
  }

  private getAuthHeader(): Record<string, string> {
    const token = this.getToken();
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
    return {};
  }

  private async request<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeader(),
        ...options.headers,
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        this.setToken(null);
      }
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || `Request failed with status ${response.status}`);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  }

  async register(data: RegisterData): Promise<User> {
    return this.request<User>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async login(data: LoginData): Promise<Token> {
    return this.request<Token>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getCurrentUser(): Promise<User> {
    return this.request<User>('/auth/me');
  }

  async getTasks(filter?: TaskFilter): Promise<Task[]> {
    const params = new URLSearchParams();
    if (filter?.status) {
      params.append('status', filter.status);
    }
    if (filter?.search) {
      params.append('search', filter.search);
    }
    const queryString = params.toString();
    const url = queryString ? `/tasks?${queryString}` : '/tasks';
    return this.request<Task[]>(url);
  }

  async getTask(taskId: number): Promise<Task> {
    return this.request<Task>(`/tasks/${taskId}`);
  }

  async createTask(data: TaskCreate): Promise<Task> {
    return this.request<Task>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTask(taskId: number, data: TaskUpdate): Promise<Task> {
    return this.request<Task>(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTask(taskId: number): Promise<void> {
    return this.request<void>(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
  }

  async generateSubtasks(description: string): Promise<SubTaskBase[]> {
    const response = await this.request<AISubTaskResponse>('/ai/generate-subtasks', {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
    return response.subtasks;
  }

  async suggestPriority(title: string, description?: string): Promise<AIPriorityResponse> {
    return this.request<AIPriorityResponse>('/ai/suggest-priority', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
  }

  async reorderTasks(items: { task_id: number; order_index: number }[]): Promise<void> {
    return this.request<void>('/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }
}

export const api = new ApiService();
