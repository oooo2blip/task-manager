export interface User {
  id: number;
  username: string;
  email: string;
  created_at: string;
}

export type Priority = 'high' | 'medium' | 'low';
export type Status = 'todo' | 'in_progress' | 'done';

export interface SubTaskBase {
  title: string;
  description?: string;
}

export interface Task {
  id: number;
  title: string;
  description?: string;
  status: Status;
  priority: Priority;
  order_index: number;
  created_at: string;
  updated_at: string;
  owner_id: number;
  parent_id?: number;
  subtasks: Task[];
}

export interface TaskReorderItem {
  task_id: number;
  order_index: number;
}

export interface TaskReorderRequest {
  items: TaskReorderItem[];
}

export interface TaskCreate {
  title: string;
  description?: string;
  status?: Status;
  priority?: Priority;
  parent_id?: number;
}

export interface TaskUpdate {
  title?: string;
  description?: string;
  status?: Status;
  priority?: Priority;
}

export interface LoginData {
  username: string;
  password: string;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
}

export interface Token {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in?: number;
}

export interface TokenRefreshRequest {
  refresh_token: string;
}

export interface AISubTaskResponse {
  subtasks: SubTaskBase[];
}

export interface AIPriorityResponse {
  priority: Priority;
  reason: string;
}

export interface TaskFilter {
  status?: Status;
  search?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  message: string;
  code: number;
}

export interface ApiListResponse<T> {
  success: boolean;
  data: T[];
  message: string;
  code: number;
  total: number;
}
