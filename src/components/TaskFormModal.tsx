import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Task, TaskDraftInput, TaskPriority, TaskStatus } from '../types/smarttask';

interface TaskFormModalProps {
  open: boolean;
  editingTask: Task | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: TaskDraftInput, taskId?: number) => void;
}

const CATEGORIES = ['General', 'Engineering', 'Product', 'Design', 'Operations', 'Personal'];

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function TaskFormModal({
  open,
  editingTask,
  busy,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [dueDateLocal, setDueDateLocal] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setCategory(editingTask.category || 'General');
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setDueDateLocal(toLocalDatetimeInput(editingTask.due_date));
    } else {
      setTitle('');
      setDescription('');
      setCategory('General');
      setPriority('Medium');
      setStatus('To Do');
      setDueDateLocal('');
    }
    setFormError(null);
  }, [open, editingTask]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Task title is required.');
      return;
    }
    const dueIso = dueDateLocal ? new Date(dueDateLocal).toISOString() : null;
    onSubmit(
      {
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        status,
        due_date: dueIso,
      },
      editingTask?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/40 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-rose-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              {editingTask ? 'Edit Task' : 'New Task'}
            </h2>
            <p className="text-xs text-zinc-500">
              Submits a change proposal for your confirmation before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 min-h-0 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Prepare Q4 Sprint Retrospective"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add context, links, or acceptance criteria..."
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Due Date & Time</label>
            <input
              type="datetime-local"
              value={dueDateLocal}
              onChange={(e) => setDueDateLocal(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 font-mono-tabular focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          </div>
          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-rose-100 bg-white px-5 py-3.5 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white transition-all hover:from-orange-700 hover:to-rose-600 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {busy ? 'Preparing…' : 'Review Proposed Change'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
