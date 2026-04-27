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
  SubTaskBase,
  ApiResponse,
  ApiListResponse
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

  private async extractData<T>(response: ApiResponse<T>): Promise<T> {
    if (!response.success) {
      throw new Error(response.message || '请求失败');
    }
    if (response.data === null) {
      return null as T;
    }
    return response.data;
  }

  private async extractListData<T>(response: ApiListResponse<T>): Promise<T[]> {
    if (!response.success) {
      throw new Error(response.message || '请求失败');
    }
    return response.data || [];
  }

  async register(data: RegisterData): Promise<Token> {
    return this.request<Token>('/auth/register', {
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
    const response = await this.request<ApiResponse<User>>('/auth/me');
    return this.extractData(response);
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
    const response = await this.request<ApiListResponse<Task>>(url);
    return this.extractListData(response);
  }

  async getTask(taskId: number): Promise<Task> {
    const response = await this.request<ApiResponse<Task>>(`/tasks/${taskId}`);
    return this.extractData(response);
  }

  async createTask(data: TaskCreate): Promise<Task> {
    const response = await this.request<ApiResponse<Task>>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return this.extractData(response);
  }

  async updateTask(taskId: number, data: TaskUpdate): Promise<Task> {
    const response = await this.request<ApiResponse<Task>>(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return this.extractData(response);
  }

  async deleteTask(taskId: number): Promise<void> {
    const response = await this.request<ApiResponse<null>>(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
    if (!response.success) {
      throw new Error(response.message || '删除失败');
    }
  }

  async generateSubtasks(description: string): Promise<SubTaskBase[]> {
    const response = await this.request<ApiResponse<AISubTaskResponse>>('/ai/generate-subtasks', {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
    const data = await this.extractData(response);
    return data?.subtasks || [];
  }

  async suggestPriority(title: string, description?: string): Promise<AIPriorityResponse> {
    const response = await this.request<ApiResponse<AIPriorityResponse>>('/ai/suggest-priority', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
    return this.extractData(response);
  }

  async reorderTasks(items: { task_id: number; order_index: number }[]): Promise<Task[]> {
    const response = await this.request<ApiListResponse<Task>>('/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
    return this.extractListData(response);
  }
}

export const api = new ApiService();
