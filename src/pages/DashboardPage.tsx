import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CalendarHeart,
  CheckCircle2,
  Clock,
  Heart,
  HeartHandshake,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CalendarEvent,
  NavPage,
  PendingConfirmation,
  Task,
  TaskAnalytics,
} from '../types/smarttask';
import { SmartImage } from '../components/SmartImage';

interface DashboardPageProps {
  userName?: string;
  analytics: TaskAnalytics | null;
  tasks: Task[];
  events: CalendarEvent[];
  pendingConfirmations: PendingConfirmation[];
  loading: boolean;
  aiBusy: boolean;
  aiError: string | null;
  onNavigate: (page: NavPage) => void;
  onNewTask: () => void;
  onNewEvent: () => void;
  onReviewConfirmation: (conf: PendingConfirmation) => void;
  onSubmitAiDraft: (prompt: string) => void;
  onLoadSampleData?: () => void;
}

const LOVING_PROMPT_IDEAS = [
  'Schedule morning gratitude & focus tomorrow 09:00 to 10:00',
  'Add high priority task to call family tonight',
  'Schedule coffee catch-up Friday 16:00 to 17:00',
];

export function DashboardPage({
  userName,
  analytics,
  tasks,
  events,
  pendingConfirmations,
  loading,
  aiBusy,
  aiError,
  onNavigate,
  onNewTask,
  onNewEvent,
  onReviewConfirmation,
  onSubmitAiDraft,
  onLoadSampleData,
}: DashboardPageProps) {
  const [aiPrompt, setAiPrompt] = useState('');

  const handleAiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    onSubmitAiDraft(aiPrompt.trim());
    setAiPrompt('');
  };

  const firstName = userName ? userName.split(' ')[0] : 'Friend';
  const todayIso = new Date().toISOString().slice(0, 10);
  const todaysEvents = events.filter((ev) => ev.start_time.slice(0, 10) === todayIso);
  const priorityTasks = tasks.filter((t) => t.status !== 'Completed').slice(0, 5);
  const productivityPct = analytics?.productivity_percentage ?? 0;

  return (
    <div className="space-y-6">
      {/* Warm Greeting + AI Draft Split */}
      <section className="rounded-2xl border border-rose-200/70 bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-xs">
        <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between bg-gradient-to-br from-white via-[#fffaf8] to-[#fff4f2]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-600">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                <span>Made with care for your day</span>
              </div>
              <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold text-zinc-900">
                Hello, {firstName} — plan with love &amp; calm
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                Describe a task or heartfelt plan below. Every proposed change waits for your explicit approval.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onNewTask}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0 shadow-xs"
              >
                <Plus className="h-4 w-4" />
                New Task
              </button>
              <button
                type="button"
                onClick={onNewEvent}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-rose-50/60 whitespace-nowrap shrink-0"
              >
                <CalendarHeart className="h-4 w-4 text-rose-500" />
                Schedule Event
              </button>
            </div>
          </div>

          <form onSubmit={handleAiSubmit} className="mt-5 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='Try: "Plan dinner date tomorrow 19:00 to 21:00" or "Add high priority task"'
              className="flex-1 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
            />
            <button
              type="submit"
              disabled={aiBusy || !aiPrompt.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              {aiBusy ? 'Drafting…' : 'Draft Proposal'}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500">Quick ideas:</span>
            {LOVING_PROMPT_IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setAiPrompt(idea)}
                className="rounded-lg border border-orange-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
              >
                {idea}
              </button>
            ))}
          </div>

          {aiError && <p className="mt-3 text-xs text-red-600">{aiError}</p>}
        </div>

        <div className="hidden lg:block lg:col-span-4 relative border-l border-rose-100 bg-zinc-100 min-h-[210px]">
          <SmartImage
            src="/src/assets/images/dashboard_focus_banner_1797243204703.jpg"
            alt="Organized minimalist desk setup with orange weekly planner and notebook"
            fallbackTitle="SmartTask Planner"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/75 via-zinc-950/15 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="text-xs font-medium text-rose-200">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </p>
            <p className="font-display text-sm font-bold">
              Mindful planning, crafted with heart
            </p>
          </div>
        </div>
      </section>

      {/* Rich 5-Card KPI Strip (single balanced row on tablet/desktop) */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="rounded-2xl border border-rose-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between transition-colors hover:border-rose-300">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Total Tasks</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <Heart className="h-4 w-4 fill-rose-500/20" />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-zinc-900">
              {loading ? '—' : analytics?.total_tasks ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">All cared-for items</p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between transition-colors hover:border-emerald-300">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Completed</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-600">
              {loading ? '—' : analytics?.completed_tasks ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Finished with pride</p>
          </div>
        </div>

        <div className="rounded-2xl border border-orange-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between transition-colors hover:border-orange-300">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Pending</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-orange-600">
              {loading ? '—' : analytics?.pending_tasks ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Ready for your focus</p>
          </div>
        </div>

        <div className="rounded-2xl border border-red-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between transition-colors hover:border-red-300">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Overdue</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-red-600">
              {loading ? '—' : analytics?.overdue_tasks ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Gentle attention needed</p>
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 rounded-2xl border border-rose-200 bg-gradient-to-br from-white to-rose-50/70 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-700">Productivity</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white">
              <HeartHandshake className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-zinc-900">
              {loading ? '—' : `${productivityPct}%`}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500 transition-all"
                style={{ width: `${Math.min(100, Math.max(4, productivityPct))}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Pending Confirmations Alert Queue */}
      {pendingConfirmations.length > 0 && (
        <section className="rounded-2xl border border-rose-200 bg-gradient-to-r from-orange-50/70 to-rose-50/70 p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              <h2 className="font-display text-base font-bold text-zinc-900">
                Awaiting Your Loving Approval ({pendingConfirmations.length})
              </h2>
            </div>
          </div>
          <div className="mt-4 divide-y divide-rose-100 rounded-xl border border-rose-200 bg-white">
            {pendingConfirmations.map((conf) => (
              <div
                key={conf.confirmation_id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{conf.summary}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {conf.entity_type} · {conf.action} · Expires{' '}
                    {new Date(conf.expires_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onReviewConfirmation(conf)}
                  className="rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0"
                >
                  Review &amp; Decide
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Split: Weekly Chart + Today's Agenda */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-rose-200/70 bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-zinc-900">
                Weekly Task Progress
              </h2>
              <p className="text-xs text-zinc-500">Tasks created vs completed over the past 7 days</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap shrink-0"
            >
              Full Analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 h-64 w-full">
            {analytics && analytics.weekly_progress.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.weekly_progress} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#fff1f2" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #fecdd3',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="created" name="Created" fill="#fecdd3" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#ea580c" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Create and confirm tasks to watch your progress bloom.
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-rose-200/70 bg-white p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-zinc-900">
                Today&apos;s Schedule
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap shrink-0"
              >
                Open Calendar
              </button>
            </div>

            {todaysEvents.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-rose-200 bg-rose-50/30 p-6 text-center">
                <CalendarHeart className="mx-auto h-7 w-7 text-rose-500" />
                <p className="mt-2 text-sm font-semibold text-zinc-800">
                  A peaceful, open day ahead
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Schedule something meaningful—a meeting, study block, or time with loved ones.
                </p>
                <button
                  type="button"
                  onClick={onNewEvent}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Schedule Event
                </button>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-rose-100">
                {todaysEvents.map((ev) => (
                  <div key={ev.id} className="py-3">
                    <p className="text-sm font-semibold text-zinc-900">{ev.title}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 font-mono-tabular">
                      {new Date(ev.start_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(ev.end_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {ev.category}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Active Tasks Snapshot */}
      <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">
              Active Tasks Queue
            </h2>
            <p className="text-xs text-zinc-500">Next meaningful deliverables ordered by due date</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap shrink-0"
          >
            View All Tasks
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {priorityTasks.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-rose-200 bg-rose-50/30 p-8 text-center">
            <Heart className="mx-auto h-7 w-7 text-rose-500 fill-rose-500/20" />
            <p className="mt-2 text-sm font-semibold text-zinc-900">Your queue is clear and calm</p>
            <p className="mt-1 text-xs text-zinc-500">
              Add your first task and confirm it to start tracking progress with care.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onNewTask}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Create First Task
              </button>
              {onLoadSampleData && tasks.length === 0 && (
                <button
                  type="button"
                  onClick={onLoadSampleData}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                >
                  Load Sample Data
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-rose-100">
            {priorityTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{task.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    <span>{task.category}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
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
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{task.status}</span>
                  </p>
                </div>
                <div className="text-xs font-mono-tabular text-zinc-500">
                  {task.is_overdue ? (
                    <span className="font-semibold text-red-600">
                      Overdue · {task.due_date ? new Date(task.due_date).toLocaleDateString() : ''}
                    </span>
                  ) : task.due_date ? (
                    `Due ${new Date(task.due_date).toLocaleDateString()}`
                  ) : (
                    'No due date'
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
