import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useTaskStore } from '../stores/taskStore';
import { toast } from '../stores/toastStore';
import type { Task, Status } from '../types';
import { Sidebar } from './Sidebar';
import { TaskCard } from './TaskCard';
import { TaskForm } from './TaskForm';

export function Dashboard() {
  const navigate = useNavigate();
  const { user, logout, initialize, isInitialized, isLoading: authLoading } = useAuthStore();
  const { tasks, filter, setFilter, fetchTasks, updateTask, deleteTask, reorderTasks } = useTaskStore();
  
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [searchQuery, setSearchQuery] = useState(filter.search || '');
  const [isDeleting, setIsDeleting] = useState<number | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<number | null>(null);

  useEffect(() => {
    if (!isInitialized) {
      initialize();
    }
  }, [isInitialized, initialize]);

  useEffect(() => {
    if (isInitialized && user) {
      fetchTasks();
    }
  }, [isInitialized, user, fetchTasks]);

  useEffect(() => {
    if (filter.search !== undefined && filter.search !== searchQuery) {
      setSearchQuery(filter.search);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilter({ ...filter, search: searchQuery || undefined });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleStatusChange = useCallback((status: Status | undefined) => {
    setFilter({ ...filter, status });
  }, [filter, setFilter]);

  const handleSearchChange = useCallback((query: string) => {
    setSearchQuery(query);
  }, []);

  const handleEditTask = useCallback((task: Task) => {
    setEditingTask(task);
    setShowTaskForm(true);
  }, []);

  const handleDeleteTask = useCallback(async (taskId: number) => {
    if (isDeleting !== null) return;
    
    if (!window.confirm('确定要删除这个任务吗？\n子任务也会被一起删除。')) {
      return;
    }
    
    setIsDeleting(taskId);
    try {
      await deleteTask(taskId);
      toast.success('任务删除成功');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '删除任务失败');
    } finally {
      setIsDeleting(null);
    }
  }, [deleteTask, isDeleting]);

  const handleStatusUpdate = useCallback(async (taskId: number, status: Status) => {
    if (isUpdatingStatus === taskId) return;
    
    setIsUpdatingStatus(taskId);
    try {
      await updateTask(taskId, { status });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '更新状态失败');
    } finally {
      setIsUpdatingStatus(null);
    }
  }, [updateTask, isUpdatingStatus]);

  const handleCloseForm = useCallback(() => {
    setShowTaskForm(false);
    setEditingTask(null);
  }, []);

  const handleFormSuccess = useCallback(() => {
    handleCloseForm();
    fetchTasks();
  }, [handleCloseForm, fetchTasks]);

  const handleLogout = useCallback(() => {
    logout();
    toast.info('已退出登录');
    navigate('/login');
  }, [logout, navigate]);

  const handleReorderSubtasks = useCallback(async (items: { task_id: number; order_index: number }[]) => {
    try {
      await reorderTasks(items);
      toast.success('排序已更新');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '排序失败');
    }
  }, [reorderTasks]);

  if (authLoading || !isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin w-10 h-10 border-4 border-primary-600 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  const getFilterLabel = () => {
    if (filter.status === 'todo') return '待办任务';
    if (filter.status === 'in_progress') return '进行中任务';
    if (filter.status === 'done') return '已完成任务';
    return '全部任务';
  };

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 bg-primary-600 rounded-lg">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900">AI任务管理系统</h1>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => { setEditingTask(null); setShowTaskForm(true); }}
              className="btn-primary flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              新建任务
            </button>

            <div className="flex items-center gap-3 pl-4 border-l border-gray-200">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">{user?.username}</p>
                <p className="text-xs text-gray-500">{user?.email}</p>
              </div>
              <div className="flex items-center justify-center w-10 h-10 bg-primary-100 rounded-full">
                <span className="text-primary-700 font-medium">
                  {user?.username?.charAt(0).toUpperCase()}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="退出登录"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          selectedStatus={filter.status}
          onStatusChange={handleStatusChange}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
        />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900">{getFilterLabel()}</h2>
              <p className="text-gray-600 mt-1">
                共 {tasks.length} 个任务
                {filter.search && (
                  <span className="ml-2 text-primary-600">
                    （搜索："{filter.search}"）
                  </span>
                )}
              </p>
            </div>

            {tasks.length === 0 ? (
              <div className="card p-12 text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
                  <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">暂无任务</h3>
                <p className="text-gray-500 mb-4">
                  {filter.search 
                    ? '没有找到匹配的任务，请尝试其他关键词' 
                    : filter.status
                      ? `当前筛选条件下没有任务`
                      : '点击"新建任务"开始创建你的第一个任务'
                  }
                </p>
                {!filter.search && !filter.status && (
                  <button
                    onClick={() => { setEditingTask(null); setShowTaskForm(true); }}
                    className="btn-primary"
                  >
                    创建任务
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onEdit={handleEditTask}
                    onDelete={handleDeleteTask}
                    onStatusChange={handleStatusUpdate}
                    onReorderSubtasks={handleReorderSubtasks}
                  />
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {showTaskForm && (
        <TaskForm
          task={editingTask}
          onClose={handleCloseForm}
          onSuccess={handleFormSuccess}
        />
      )}
    </div>
  );
}
