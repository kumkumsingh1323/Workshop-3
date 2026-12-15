import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Heart,
  HeartHandshake,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TaskAnalytics } from '../types/smarttask';

interface AnalyticsPageProps {
  analytics: TaskAnalytics | null;
  loading: boolean;
}

export function AnalyticsPage({ analytics, loading }: AnalyticsPageProps) {
  if (loading && !analytics) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-rose-100" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-2xl bg-rose-50" />
          <div className="h-80 animate-pulse rounded-2xl bg-rose-50" />
        </div>
      </div>
    );
  }

  const data = analytics || {
    total_tasks: 0,
    completed_tasks: 0,
    pending_tasks: 0,
    in_progress_tasks: 0,
    overdue_tasks: 0,
    productivity_percentage: 0,
    weekly_progress: [],
    monthly_progress: [],
    priority_distribution: [],
    category_distribution: [],
  };

  const hasAnyPriority = data.priority_distribution.some((d) => d.count > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-900">Analytics</h1>
        <p className="text-sm text-zinc-500 mt-0.5">
          Mindful productivity metrics, weekly &amp; monthly execution trends, and priority distribution.
        </p>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="rounded-2xl border border-rose-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Total Tasks</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <Heart className="h-4 w-4 fill-rose-500/20" />
            </span>
          </div>
          <p className="mt-3 font-mono-tabular text-2xl sm:text-3xl font-bold text-zinc-900">
            {data.total_tasks}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Completed</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-600">
            {data.completed_tasks}
          </p>
        </div>

        <div className="rounded-2xl border border-orange-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Pending</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono-tabular text-2xl sm:text-3xl font-bold text-orange-600">
            {data.pending_tasks}
          </p>
        </div>

        <div className="rounded-2xl border border-red-200/70 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-600">Overdue</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono-tabular text-2xl sm:text-3xl font-bold text-red-600">
            {data.overdue_tasks}
          </p>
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
              {data.productivity_percentage}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500 transition-all"
                style={{ width: `${Math.min(100, Math.max(4, data.productivity_percentage))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Weekly Progress */}
        <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
          <h2 className="font-display text-base font-bold text-zinc-900">Weekly Progress</h2>
          <p className="text-xs text-zinc-500">Daily tasks created vs completed over 7 days</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_progress} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#fff1f2" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="created" name="Created" fill="#fecdd3" radius={[5, 5, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#ea580c" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Monthly Progress */}
        <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
          <h2 className="font-display text-base font-bold text-zinc-900">Monthly Progress</h2>
          <p className="text-xs text-zinc-500">Rolling 4-week throughput trend</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthly_progress} margin={{ top: 10, right: 16, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#fff1f2" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="created" name="Created" stroke="#fb7185" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="completed" name="Completed" stroke="#ea580c" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Priority Distribution */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6">
          <h2 className="font-display text-base font-bold text-zinc-900">Priority Distribution</h2>
          <p className="text-xs text-zinc-500">Breakdown of tasks by urgency tier</p>
          <div className="mt-4 h-72 w-full">
            {hasAnyPriority ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.priority_distribution.filter((d) => d.count > 0)}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={92}
                    paddingAngle={3}
                  >
                    {data.priority_distribution
                      .filter((d) => d.count > 0)
                      .map((entry) => (
                        <Cell key={entry.key} fill={entry.fill} />
                      ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                No tasks recorded yet to compute priority distribution.
              </div>
            )}
          </div>
        </section>

        {/* Category Breakdown */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6">
          <h2 className="font-display text-base font-bold text-zinc-900">Category Breakdown</h2>
          <p className="text-xs text-zinc-500">Completed vs pending volume across categories</p>
          <div className="mt-4 h-72 w-full">
            {data.category_distribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.category_distribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#16a34a" />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="#f97316" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Category statistics appear after you create and confirm tasks.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
