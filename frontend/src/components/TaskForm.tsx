import { useState, useEffect } from 'react';
import type { Task, TaskCreate, TaskUpdate, Priority, Status, SubTaskBase } from '../types';
import { useTaskStore } from '../stores/taskStore';
import { toast } from '../stores/toastStore';

interface TaskFormProps {
  task?: Task | null;
  onClose: () => void;
  onSuccess: () => void;
  parentId?: number;
}

const priorityOptions: { value: Priority; label: string }[] = [
  { value: 'high', label: '高优先级' },
  { value: 'medium', label: '中优先级' },
  { value: 'low', label: '低优先级' },
];

const statusOptions: { value: Status; label: string }[] = [
  { value: 'todo', label: '待办' },
  { value: 'in_progress', label: '进行中' },
  { value: 'done', label: '已完成' },
];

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

export function TaskForm({ task, onClose, onSuccess, parentId }: TaskFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<Status>('todo');
  const [generatedSubtasks, setGeneratedSubtasks] = useState<SubTaskBase[]>([]);
  const [selectedSubtasks, setSelectedSubtasks] = useState<Set<number>>(new Set());
  const [isGenerating, setIsGenerating] = useState(false);
  const [localError, setLocalError] = useState('');
  const [aiSuggestionUsed, setAiSuggestionUsed] = useState(false);
  const [aiPriorityReason, setAiPriorityReason] = useState('');

  const { createTask, updateTask, generateSubtasks, suggestPriority, isLoading } = useTaskStore();

  const isEdit = !!task;

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setPriority(task.priority);
      setStatus(task.status);
    }
  }, [task]);

  const handleSuggestPriority = async () => {
    if (!title.trim()) {
      setLocalError('请先输入任务标题');
      return;
    }
    try {
      const response = await suggestPriority(title, description);
      setPriority(response.priority);
      setAiPriorityReason(response.reason);
      setAiSuggestionUsed(true);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : '获取优先级建议失败');
    }
  };

  const handleGenerateSubtasks = async () => {
    if (!title.trim() && !description.trim()) {
      setLocalError('请先输入任务标题或描述');
      return;
    }
    setIsGenerating(true);
    try {
      const subtasks = await generateSubtasks(`${title} ${description}`.trim());
      setGeneratedSubtasks(subtasks);
      setSelectedSubtasks(new Set(subtasks.map((_, index) => index)));
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : '生成子任务失败');
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleSubtask = (index: number) => {
    setSelectedSubtasks((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (!title.trim()) {
      setLocalError('请输入任务标题');
      return;
    }

    try {
      if (isEdit && task) {
        const updateData: TaskUpdate = {
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          status,
        };
        await updateTask(task.id, updateData);

        const subtasksToCreate = generatedSubtasks.filter((_, index) =>
          selectedSubtasks.has(index)
        );
        for (const subtask of subtasksToCreate) {
          await createTask({
            title: subtask.title,
            description: subtask.description,
            parent_id: task.id,
          });
        }
        toast.success('任务更新成功');
      } else {
        const createData: TaskCreate = {
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          status,
          parent_id: parentId,
        };
        const newTask = await createTask(createData);

        const subtasksToCreate = generatedSubtasks.filter((_, index) =>
          selectedSubtasks.has(index)
        );
        for (const subtask of subtasksToCreate) {
          await createTask({
            title: subtask.title,
            description: subtask.description,
            parent_id: newTask.id,
          });
        }
        toast.success('任务创建成功');
      }
      onSuccess();
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '操作失败';
      setLocalError(errorMsg);
      toast.error(errorMsg);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">
              {isEdit ? '编辑任务' : '新建任务'}
            </h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {localError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {localError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              任务标题 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-field"
              placeholder="请输入任务标题"
              disabled={isLoading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              任务描述
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field min-h-24 resize-vertical"
              placeholder="请输入任务描述（AI将根据描述生成子任务）"
              disabled={isLoading}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                优先级
              </label>
              <div className="flex gap-2">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="input-field flex-1"
                  disabled={isLoading}
                >
                  {priorityOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSuggestPriority}
                  disabled={isLoading}
                  className="px-3 py-2 bg-purple-100 hover:bg-purple-200 text-purple-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1"
                  title="AI智能建议"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  AI建议
                </button>
              </div>
              {aiSuggestionUsed && aiPriorityReason && (
                <div className="mt-2 p-2 bg-purple-50 border border-purple-200 rounded-lg">
                  <div className="flex items-center gap-1 text-xs text-purple-700 mb-1">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="font-medium">AI建议理由</span>
                  </div>
                  <p className="text-xs text-purple-600">{aiPriorityReason}</p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                状态
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Status)}
                className="input-field"
                disabled={isLoading}
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEdit && task && task.subtasks.length > 0 && (
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <div className="flex items-center gap-2 mb-3">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
                <span className="font-medium text-gray-700">现有子任务 ({task.subtasks.length})</span>
              </div>
              <div className="space-y-2 ml-4">
                {task.subtasks.map((subtask) => (
                  <div 
                    key={subtask.id} 
                    className={`flex items-center gap-2 text-sm p-2 rounded-lg ${subtask.status === 'done' ? 'bg-green-50' : 'bg-white'} border border-gray-200`}
                  >
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium priority-${subtask.priority}`}>
                      {priorityLabels[subtask.priority]}
                    </span>
                    <span className={subtask.status === 'done' ? 'text-gray-400 line-through flex-1' : 'text-gray-700 flex-1'}>
                      {subtask.title}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full status-${subtask.status}`}>
                      {statusLabels[subtask.status]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span className="font-medium text-gray-700">
                  {isEdit ? 'AI 智能添加新子任务' : 'AI 智能生成子任务'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {generatedSubtasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleGenerateSubtasks}
                    disabled={isGenerating || isLoading}
                    className="px-3 py-2 bg-purple-100 hover:bg-purple-200 text-purple-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1"
                  >
                    {isGenerating ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        重新生成中...
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        重新生成
                      </>
                    )}
                  </button>
                )}
                {generatedSubtasks.length === 0 && (
                  <button
                    type="button"
                    onClick={handleGenerateSubtasks}
                    disabled={isGenerating || isLoading}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    {isGenerating ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        生成中...
                      </>
                    ) : (
                      '生成子任务'
                    )}
                  </button>
                )}
              </div>
            </div>

            {generatedSubtasks.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-gray-600">
                  {isEdit 
                    ? '选择要添加的新子任务（将添加到现有子任务中）：' 
                    : '选择要添加的子任务：'}
                </p>
                {generatedSubtasks.map((subtask, index) => (
                  <label
                    key={index}
                    className={`flex items-start gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                      selectedSubtasks.has(index)
                        ? 'bg-purple-100 border-purple-200'
                        : 'bg-white border-gray-200'
                    } border`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedSubtasks.has(index)}
                      onChange={() => toggleSubtask(index)}
                      className="mt-1 rounded text-purple-600 focus:ring-purple-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900">{subtask.title}</p>
                      {subtask.description && (
                        <p className="text-sm text-gray-500 mt-1">{subtask.description}</p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              disabled={isLoading}
            >
              取消
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  处理中...
                </span>
              ) : isEdit ? (
                '保存修改'
              ) : (
                '创建任务'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
