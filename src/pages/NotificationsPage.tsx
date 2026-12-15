import { useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import type { NotificationItem } from '../types/smarttask';

interface NotificationsPageProps {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
  onDelete: (id: number) => void;
}

const TYPE_LABELS: Record<NotificationItem['type'], string> = {
  overdue: 'Overdue Task',
  upcoming_deadline: 'Upcoming Deadline',
  event_reminder: 'Event Reminder',
  confirmation: 'Confirmed Action',
  system: 'System',
};

export function NotificationsPage({
  notifications,
  unreadCount,
  loading,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}: NotificationsPageProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">Notifications</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Deadline warnings, overdue alerts, upcoming event reminders, and confirmation logs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === 'all'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === 'unread'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-4 w-4 text-orange-600" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded bg-rose-50" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="mx-auto h-7 w-7 text-rose-400" />
            <p className="mt-2 text-sm font-semibold text-zinc-900">
              {filter === 'unread' ? 'All caught up with love' : 'No notifications yet'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Reminders for upcoming deadlines, overdue tasks, and scheduled events appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-rose-100">
            {visible.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  item.is_read ? 'bg-white' : 'bg-rose-50/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        item.type === 'overdue'
                          ? 'text-red-600'
                          : item.type === 'upcoming_deadline'
                          ? 'text-amber-700'
                          : item.type === 'event_reminder'
                          ? 'text-orange-600'
                          : 'text-zinc-600'
                      }`}
                    >
                      {TYPE_LABELS[item.type]}
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-zinc-500">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                    {!item.is_read && (
                      <>
                        <span className="text-zinc-300" aria-hidden="true">·</span>
                        <span className="font-semibold text-orange-600">Unread</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-zinc-900">{item.title}</h3>
                  <p className="mt-0.5 text-sm text-zinc-600">{item.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!item.is_read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    aria-label="Delete notification"
                    className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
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
