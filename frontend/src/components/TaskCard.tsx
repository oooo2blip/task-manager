import { useState } from 'react';
import type { Task, Priority, Status } from '../types';

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (taskId: number) => void;
  onStatusChange: (taskId: number, status: Status) => void;
  onReorderSubtasks: (items: { task_id: number; order_index: number }[]) => void;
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

export function TaskCard({ task, onEdit, onDelete, onStatusChange, onReorderSubtasks }: TaskCardProps) {
  const [draggedSubtaskId, setDraggedSubtaskId] = useState<number | null>(null);
  const [dragOverSubtaskId, setDragOverSubtaskId] = useState<number | null>(null);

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

  const handleSubtaskToggle = (subtaskId: number, currentStatus: Status) => {
    const newStatus: Status = currentStatus === 'done' ? 'todo' : 'done';
    onStatusChange(subtaskId, newStatus);
  };

  const handleDragStart = (e: React.DragEvent, subtaskId: number) => {
    setDraggedSubtaskId(subtaskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', subtaskId.toString());
  };

  const handleDragOver = (e: React.DragEvent, subtaskId: number) => {
    e.preventDefault();
    if (draggedSubtaskId !== subtaskId) {
      setDragOverSubtaskId(subtaskId);
    }
  };

  const handleDragLeave = () => {
    setDragOverSubtaskId(null);
  };

  const handleDrop = (e: React.DragEvent, targetSubtaskId: number) => {
    e.preventDefault();
    
    if (!draggedSubtaskId || draggedSubtaskId === targetSubtaskId) {
      setDraggedSubtaskId(null);
      setDragOverSubtaskId(null);
      return;
    }

    const subtasks = [...task.subtasks];
    const draggedIndex = subtasks.findIndex(s => s.id === draggedSubtaskId);
    const targetIndex = subtasks.findIndex(s => s.id === targetSubtaskId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedSubtaskId(null);
      setDragOverSubtaskId(null);
      return;
    }

    const [removed] = subtasks.splice(draggedIndex, 1);
    subtasks.splice(targetIndex, 0, removed);

    const reorderItems = subtasks.map((subtask, index) => ({
      task_id: subtask.id,
      order_index: index,
    }));

    onReorderSubtasks(reorderItems);

    setDraggedSubtaskId(null);
    setDragOverSubtaskId(null);
  };

  const handleDragEnd = () => {
    setDraggedSubtaskId(null);
    setDragOverSubtaskId(null);
  };

  const completedSubtasks = task.subtasks.filter(s => s.status === 'done').length;
  const totalSubtasks = task.subtasks.length;
  const progressPercentage = totalSubtasks > 0 ? (completedSubtasks / totalSubtasks) * 100 : 0;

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
                {completedSubtasks}/{totalSubtasks} 子任务
              </span>
            )}
          </div>

          {totalSubtasks > 0 && (
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>任务进度</span>
                <span>{Math.round(progressPercentage)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
            </div>
          )}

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
          <p className="text-sm font-medium text-gray-700 mb-2">子任务（可拖拽排序）：</p>
          <div className="space-y-2 ml-4">
            {task.subtasks.map((subtask) => (
              <div 
                key={subtask.id} 
                draggable
                onDragStart={(e) => handleDragStart(e, subtask.id)}
                onDragOver={(e) => handleDragOver(e, subtask.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, subtask.id)}
                onDragEnd={handleDragEnd}
                className={`flex items-center gap-2 text-sm p-2 rounded-lg cursor-grab active:cursor-grabbing transition-all ${
                  draggedSubtaskId === subtask.id 
                    ? 'opacity-50 scale-95' 
                    : dragOverSubtaskId === subtask.id
                      ? 'border-2 border-primary-500 bg-primary-50'
                      : subtask.status === 'done' 
                        ? 'bg-green-50 hover:bg-green-100' 
                        : 'bg-gray-50 hover:bg-gray-100'
                }`}
              >
                <svg 
                  className="w-4 h-4 text-gray-400 cursor-grab flex-shrink-0" 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                </svg>
                <input
                  type="checkbox"
                  checked={subtask.status === 'done'}
                  onChange={() => handleSubtaskToggle(subtask.id, subtask.status)}
                  onClick={(e) => e.stopPropagation()}
                  onDragStart={(e) => e.stopPropagation()}
                  className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 cursor-pointer flex-shrink-0"
                />
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium priority-${subtask.priority} flex-shrink-0`}>
                  {priorityLabels[subtask.priority]}
                </span>
                <span className={subtask.status === 'done' ? 'text-gray-400 line-through flex-1 min-w-0' : 'text-gray-700 flex-1 min-w-0'}>
                  {subtask.title}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded-full status-${subtask.status} flex-shrink-0`}>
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
