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
  ApiListResponse,
  TokenRefreshRequest
} from '../types';

const API_BASE = '/api';
const TOKEN_KEY = 'token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const TOKEN_EXPIRE_KEY = 'token_expire';
const REFRESH_THRESHOLD_MS = 5 * 60 * 1000;

class ApiService {
  private token: string | null = null;
  private refreshToken: string | null = null;
  private tokenExpire: number | null = null;
  private isRefreshing = false;
  private refreshPromise: Promise<Token | null> | null = null;

  constructor() {
    this.loadTokens();
  }

  private loadTokens(): void {
    try {
      this.token = localStorage.getItem(TOKEN_KEY);
      this.refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      const expireStr = localStorage.getItem(TOKEN_EXPIRE_KEY);
      this.tokenExpire = expireStr ? parseInt(expireStr, 10) : null;
    } catch (e) {
      console.error('Failed to load tokens from localStorage:', e);
    }
  }

  setTokens(token: string | null, refreshToken: string | null, expiresIn?: number): void {
    this.token = token;
    this.refreshToken = refreshToken;
    
    if (token && expiresIn) {
      this.tokenExpire = Date.now() + (expiresIn * 1000);
    } else if (!token) {
      this.tokenExpire = null;
    }

    try {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
        if (refreshToken) {
          localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
        }
        if (this.tokenExpire) {
          localStorage.setItem(TOKEN_EXPIRE_KEY, this.tokenExpire.toString());
        }
      } else {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        localStorage.removeItem(TOKEN_EXPIRE_KEY);
      }
    } catch (e) {
      console.error('Failed to save tokens to localStorage:', e);
    }
  }

  clearTokens(): void {
    this.setTokens(null, null);
  }

  getToken(): string | null {
    if (this.token) {
      return this.token;
    }
    const stored = localStorage.getItem(TOKEN_KEY);
    if (stored) {
      this.token = stored;
      return stored;
    }
    return null;
  }

  getRefreshToken(): string | null {
    if (this.refreshToken) {
      return this.refreshToken;
    }
    const stored = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (stored) {
      this.refreshToken = stored;
      return stored;
    }
    return null;
  }

  isTokenExpiringSoon(): boolean {
    if (!this.tokenExpire) {
      return true;
    }
    return Date.now() + REFRESH_THRESHOLD_MS >= this.tokenExpire;
  }

  async refreshAccessToken(): Promise<Token | null> {
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      return null;
    }

    this.isRefreshing = true;
    
    this.refreshPromise = this.performRefresh(refreshToken);
    
    try {
      const result = await this.refreshPromise;
      return result;
    } finally {
      this.isRefreshing = false;
      this.refreshPromise = null;
    }
  }

  private async performRefresh(refreshToken: string): Promise<Token | null> {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken } as TokenRefreshRequest),
      });

      if (!response.ok) {
        console.warn('Token refresh failed with status:', response.status);
        this.clearTokens();
        return null;
      }

      const data = await response.json();
      
      if (!data.success) {
        console.warn('Token refresh failed:', data.message);
        this.clearTokens();
        return null;
      }

      const newToken = data.data as Token;
      
      this.setTokens(
        newToken.access_token,
        newToken.refresh_token || refreshToken,
        newToken.expires_in
      );

      console.log('Token refreshed successfully');
      return newToken;
    } catch (error) {
      console.error('Token refresh failed:', error);
      this.clearTokens();
      return null;
    }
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
    options: RequestInit = {},
    isRetry: boolean = false
  ): Promise<ApiResponse<T> | ApiListResponse<T>> {
    const token = this.getToken();
    
    if (token && this.isTokenExpiringSoon() && !isRetry) {
      console.log('Token is expiring soon, attempting refresh...');
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        console.log('Token refreshed, retrying request...');
        return this.request(url, options, true);
      }
    }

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
        if (!isRetry && this.getRefreshToken()) {
          console.log('Received 401, attempting token refresh...');
          const refreshed = await this.refreshAccessToken();
          if (refreshed) {
            console.log('Token refreshed after 401, retrying request...');
            return this.request(url, options, true);
          }
        }
        
        console.warn('Authentication failed, clearing tokens');
        this.clearTokens();
        throw new Error('认证失败，请重新登录');
      }
      
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || error.detail || `请求失败，状态码: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.success) {
      if (data.code === 401) {
        if (!isRetry && this.getRefreshToken()) {
          console.log('Received 401 in response, attempting token refresh...');
          const refreshed = await this.refreshAccessToken();
          if (refreshed) {
            console.log('Token refreshed after 401 response, retrying request...');
            return this.request(url, options, true);
          }
        }
        
        console.warn('Authentication failed in response, clearing tokens');
        this.clearTokens();
        throw new Error('认证失败，请重新登录');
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
    const token = this.extractData(response as ApiResponse<Token>);
    
    if (token) {
      this.setTokens(
        token.access_token,
        token.refresh_token,
        token.expires_in
      );
    }
    
    return token;
  }

  async login(data: LoginData): Promise<Token> {
    const response = await this.request<Token>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const token = this.extractData(response as ApiResponse<Token>);
    
    if (token) {
      this.setTokens(
        token.access_token,
        token.refresh_token,
        token.expires_in
      );
    }
    
    return token;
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

  async logout(): Promise<void> {
    this.clearTokens();
  }
}

export const api = new ApiService();
