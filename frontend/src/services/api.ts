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
  ): Promise<ApiResponse<T> | ApiListResponse<T>> {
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
      throw new Error(error.message || error.detail || `Request failed with status ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.success) {
      if (data.code === 401) {
        this.setToken(null);
      }
      throw new Error(data.message || '请求失败');
    }

    return data;
  }

  private extractData<T>(response: ApiResponse<T>): T {
    if (response.data === null) {
      return null as T;
    }
    return response.data;
  }

  private extractListData<T>(response: ApiListResponse<T>): T[] {
    return response.data || [];
  }

  async register(data: RegisterData): Promise<Token> {
    const response = await this.request<Token>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return this.extractData(response as ApiResponse<Token>);
  }

  async login(data: LoginData): Promise<Token> {
    const response = await this.request<Token>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return this.extractData(response as ApiResponse<Token>);
  }

  async getCurrentUser(): Promise<User> {
    const response = await this.request<User>('/auth/me');
    return this.extractData(response as ApiResponse<User>);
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
    const response = await this.request<Task>(url);
    return this.extractListData(response as ApiListResponse<Task>);
  }

  async getTask(taskId: number): Promise<Task> {
    const response = await this.request<Task>(`/tasks/${taskId}`);
    return this.extractData(response as ApiResponse<Task>);
  }

  async createTask(data: TaskCreate): Promise<Task> {
    const response = await this.request<Task>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return this.extractData(response as ApiResponse<Task>);
  }

  async updateTask(taskId: number, data: TaskUpdate): Promise<Task> {
    const response = await this.request<Task>(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return this.extractData(response as ApiResponse<Task>);
  }

  async deleteTask(taskId: number): Promise<void> {
    await this.request<null>(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
  }

  async generateSubtasks(description: string): Promise<SubTaskBase[]> {
    const response = await this.request<AISubTaskResponse>('/ai/generate-subtasks', {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
    const data = this.extractData(response as ApiResponse<AISubTaskResponse>);
    return data?.subtasks || [];
  }

  async suggestPriority(title: string, description?: string): Promise<AIPriorityResponse> {
    const response = await this.request<AIPriorityResponse>('/ai/suggest-priority', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
    return this.extractData(response as ApiResponse<AIPriorityResponse>);
  }

  async reorderTasks(items: { task_id: number; order_index: number }[]): Promise<Task[]> {
    const response = await this.request<Task>('/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
    return this.extractListData(response as ApiListResponse<Task>);
  }
}

export const api = new ApiService();
