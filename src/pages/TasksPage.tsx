import { useMemo, useState } from 'react';
import { AlarmClock, Check, Edit3, Heart, Plus, Search, Trash2 } from 'lucide-react';
import type { Task, TaskStatus } from '../types/smarttask';

interface TasksPageProps {
  mode: 'all' | 'upcoming' | 'completed';
  tasks: Task[];
  loading: boolean;
  onCreateTask: () => void;
  onEditTask: (task: Task) => void;
  onCompleteTask: (task: Task) => void;
  onChangeTaskStatus: (task: Task, status: TaskStatus) => void;
  onDeleteTask: (task: Task) => void;
  onSetAlarm?: (task: Task) => void;
}

export function TasksPage({
  mode,
  tasks,
  loading,
  onCreateTask,
  onEditTask,
  onCompleteTask,
  onChangeTaskStatus,
  onDeleteTask,
  onSetAlarm,
}: TasksPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deadlineFilter, setDeadlineFilter] = useState('all');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(tasks.map((t) => t.category))).sort();
    return ['all', ...unique];
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    const weekLater = now + 7 * 24 * 60 * 60 * 1000;

    return tasks.filter((task) => {
      if (mode === 'completed' && task.status !== 'Completed') return false;
      if (mode === 'upcoming') {
        if (task.status === 'Completed') return false;
        if (!task.due_date) return false;
        if (new Date(task.due_date).getTime() < now && !task.is_overdue) return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matches =
          task.title.toLowerCase().includes(q) ||
          task.description.toLowerCase().includes(q) ||
          task.category.toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (categoryFilter !== 'all' && task.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (mode === 'all' && statusFilter !== 'all' && task.status !== statusFilter) return false;

      if (deadlineFilter === 'overdue' && !task.is_overdue) return false;
      if (deadlineFilter === 'today') {
        if (!task.due_date || task.due_date.slice(0, 10) !== todayStr) return false;
      }
      if (deadlineFilter === 'week') {
        if (!task.due_date) return false;
        const tMs = new Date(task.due_date).getTime();
        if (tMs < now || tMs > weekLater) return false;
      }

      return true;
    });
  }, [tasks, mode, search, categoryFilter, priorityFilter, statusFilter, deadlineFilter]);

  const heading =
    mode === 'upcoming'
      ? 'Upcoming Tasks'
      : mode === 'completed'
      ? 'Completed Tasks'
      : 'My Tasks';

  const subtitle =
    mode === 'upcoming'
      ? 'Scheduled non-completed tasks sorted chronologically by due date.'
      : mode === 'completed'
      ? 'Archive of completed tasks with completion timestamps.'
      : 'Search, filter by priority, category, status, or deadline. Every change requires your confirmation.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">{heading}</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{subtitle}</p>
        </div>
        {mode !== 'completed' && (
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white transition-all hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-rose-200/70 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, description, or category..."
              className="w-full rounded-lg border border-zinc-300 py-2 pl-9 pr-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          {mode === 'all' && (
            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          )}

          {mode !== 'completed' && (
            <div className={mode === 'all' ? 'md:col-span-2' : 'md:col-span-4'}>
              <select
                value={deadlineFilter}
                onChange={(e) => setDeadlineFilter(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
              >
                <option value="all">All Deadlines</option>
                <option value="today">Due Today</option>
                <option value="week">Due Next 7 Days</option>
                <option value="overdue">Overdue Only</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Task List */}
      <div className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white">
        {loading ? (
          <div className="divide-y divide-rose-100 p-6 space-y-4">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded bg-rose-50" />
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-12 text-center">
            <Heart className="mx-auto h-7 w-7 text-rose-500 fill-rose-500/20" />
            <p className="mt-2 text-sm font-semibold text-zinc-900">No matching tasks found</p>
            <p className="mt-1 text-xs text-zinc-500">
              {mode === 'completed'
                ? 'Tasks you complete via confirmation will appear in this archive.'
                : 'Adjust your filters or add something meaningful to your day.'}
            </p>
            {mode !== 'completed' && (
              <button
                type="button"
                onClick={onCreateTask}
                className="mt-4 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600"
              >
                New Task
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-rose-100">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-4 px-6 py-4 transition-colors hover:bg-zinc-50/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <h3
                      className={`text-sm font-semibold ${
                        task.status === 'Completed'
                          ? 'text-zinc-500 line-through'
                          : 'text-zinc-900'
                      }`}
                    >
                      {task.title}
                    </h3>
                  </div>

                  {task.description && (
                    <p className="mt-1 text-xs text-zinc-600 line-clamp-2">{task.description}</p>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                    <span>{task.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        task.priority === 'High'
                          ? 'font-semibold text-red-600'
                          : task.priority === 'Medium'
                          ? 'font-semibold text-orange-600'
                          : 'text-zinc-600'
                      }
                    >
                      {task.priority} priority
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        task.status === 'Completed'
                          ? 'font-medium text-emerald-600'
                          : task.status === 'In Progress'
                          ? 'font-medium text-orange-600'
                          : 'text-zinc-600'
                      }
                    >
                      {task.status}
                    </span>
                    {task.due_date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono-tabular ${
                            task.is_overdue ? 'font-semibold text-red-600' : ''
                          }`}
                        >
                          {task.is_overdue ? 'Overdue: ' : 'Due: '}
                          {new Date(task.due_date).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </>
                    )}
                    {task.completed_at && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-emerald-700">
                          Completed {new Date(task.completed_at).toLocaleDateString()}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Change status for ${task.title}`}
                    value={task.status}
                    onChange={(e) => onChangeTaskStatus(task, e.target.value as TaskStatus)}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>

                  {task.status !== 'Completed' && task.due_date && onSetAlarm && (
                    <button
                      type="button"
                      onClick={() => onSetAlarm(task)}
                      title="Set custom alarm for this task's day & time"
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
                    >
                      <AlarmClock className="h-3.5 w-3.5" />
                      Alarm
                    </button>
                  )}

                  {task.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => onCompleteTask(task)}
                      title="Complete task (requires confirmation)"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Complete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    title="Edit task (requires confirmation)"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task)}
                    title="Delete task (requires confirmation)"
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
