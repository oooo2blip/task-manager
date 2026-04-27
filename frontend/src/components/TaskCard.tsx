import type { Task, Priority, Status } from '../types';

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (taskId: number) => void;
  onStatusChange: (taskId: number, status: Status) => void;
}

const priorityLabels: Record<Priority, string> = {
  high: '高优先级',
  medium: '中优先级',
  low: '低优先级',
};

const statusLabels: Record<Status, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
};

const statusOptions: Status[] = ['todo', 'in_progress', 'done'];

export function TaskCard({ task, onEdit, onDelete, onStatusChange }: TaskCardProps) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleDelete = () => {
    if (window.confirm(`确定要删除任务"${task.title}"吗？\n子任务也会被一起删除。`)) {
      onDelete(task.id);
    }
  };

  return (
    <div className="card p-5 hover:shadow-md transition-shadow duration-200">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h3 className={`font-semibold text-lg mb-2 ${task.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
            {task.title}
          </h3>
          
          {task.description && (
            <p className="text-gray-600 text-sm mb-3 line-clamp-2">
              {task.description}
            </p>
          )}

          <div className="flex flex-wrap gap-2 mb-3">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium priority-${task.priority}`}>
              {priorityLabels[task.priority]}
            </span>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium status-${task.status}`}>
              {statusLabels[task.status]}
            </span>
            {task.subtasks.length > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {task.subtasks.length} 个子任务
              </span>
            )}
          </div>

          <p className="text-gray-400 text-xs">
            创建于 {formatDate(task.created_at)}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <select
            value={task.status}
            onChange={(e) => onStatusChange(task.id, e.target.value as Status)}
            className="input-field text-sm py-1 px-2 w-24"
          >
            {statusOptions.map((s) => (
              <option key={s} value={s}>{statusLabels[s]}</option>
            ))}
          </select>

          <div className="flex gap-2">
            <button
              onClick={() => onEdit(task)}
              className="p-2 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
              title="编辑"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
            <button
              onClick={handleDelete}
              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="删除"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {task.subtasks.length > 0 && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <p className="text-sm font-medium text-gray-700 mb-2">子任务：</p>
          <div className="space-y-2 ml-4">
            {task.subtasks.map((subtask) => (
              <div 
                key={subtask.id} 
                className={`flex items-center gap-2 text-sm p-2 rounded-lg ${subtask.status === 'done' ? 'bg-green-50' : 'bg-gray-50'}`}
              >
                <span className={`w-2 h-2 rounded-full ${
                  subtask.priority === 'high' ? 'bg-red-500' :
                  subtask.priority === 'low' ? 'bg-green-500' : 'bg-yellow-500'
                }`} />
                <span className={subtask.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-700'}>
                  {subtask.title}
                </span>
                <span className={`ml-auto text-xs px-2 py-0.5 rounded-full status-${subtask.status}`}>
                  {statusLabels[subtask.status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
