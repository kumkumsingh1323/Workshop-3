import { useMemo, useState } from 'react';
import {
  AlarmClock,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEvent,
  GoogleCalendarStatus,
  NavPage,
  Task,
} from '../types/smarttask';
import { SmartImage } from '../components/SmartImage';

interface CalendarPageProps {
  events: CalendarEvent[];
  tasks: Task[];
  googleStatus: GoogleCalendarStatus | null;
  onCreateEvent: (defaultDateStr?: string) => void;
  onEditEvent: (ev: CalendarEvent) => void;
  onRescheduleEvent: (ev: CalendarEvent) => void;
  onDeleteEvent: (ev: CalendarEvent) => void;
  onSetAlarm?: (ev: CalendarEvent) => void;
  onNavigate: (page: NavPage) => void;
}

type CalendarViewMode = 'month' | 'week' | 'day';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CalendarPage({
  events,
  tasks,
  googleStatus,
  onCreateEvent,
  onEditEvent,
  onRescheduleEvent,
  onDeleteEvent,
  onSetAlarm,
  onNavigate,
}: CalendarPageProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => toIsoDate(new Date()));

  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; iso: string; inMonth: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ date: d, iso: toIsoDate(d), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ date: d, iso: toIsoDate(d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - (startWeekday + daysInMonth) + 1;
      const d = new Date(year, month + 1, nextIdx);
      cells.push({ date: d, iso: toIsoDate(d), inMonth: false });
    }
    return cells;
  }, [year, month]);

  const weekDays = useMemo(() => {
    const d = new Date(anchorDate);
    const weekday = (d.getDay() + 6) % 7;
    const monday = new Date(d);
    monday.setDate(d.getDate() - weekday);
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);
      return { date: day, iso: toIsoDate(day) };
    });
  }, [anchorDate]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of events) {
      const iso = ev.start_time.slice(0, 10);
      if (!map[iso]) map[iso] = [];
      map[iso].push(ev);
    }
    return map;
  }, [events]);

  const selectedDayEvents = useMemo(
    () => (eventsByDate[selectedDateStr] || []).slice().sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [eventsByDate, selectedDateStr]
  );

  const selectedDayTasks = useMemo(
    () => tasks.filter((t) => t.due_date && t.due_date.slice(0, 10) === selectedDateStr),
    [tasks, selectedDateStr]
  );

  const shiftPeriod = (delta: number) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + delta);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + delta * 7);
    } else {
      next.setDate(next.getDate() + delta);
      setSelectedDateStr(toIsoDate(next));
    }
    setAnchorDate(next);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">Calendar</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Monthly, weekly, and daily agenda views with confirmation-protected scheduling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-orange-50/80 border border-orange-100 p-1">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === m
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onCreateEvent(selectedDateStr)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Schedule Event
          </button>
        </div>
      </div>

      {/* Honest Google Calendar Status Bar */}
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-zinc-600">
          <span className="font-semibold text-zinc-900">Google Calendar Sync: </span>
          {googleStatus?.sync_active ? (
            <span className="text-emerald-700">
              Connected ({googleStatus.google_email}) — external modifications require confirmation.
            </span>
          ) : (
            <span>
              Not active — {googleStatus?.message || 'OAuth credentials and permissions are not configured.'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0"
        >
          Manage in Settings
        </button>
      </div>

      {/* Period Navigation */}
      <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-5 py-3">
        <h2 className="font-display text-base font-bold text-zinc-900">
          {viewMode === 'day'
            ? new Date(`${selectedDateStr}T00:00:00`).toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })
            : anchorDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              setAnchorDate(today);
              setSelectedDateStr(toIsoDate(today));
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous period"
            className="rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Next period"
            className="rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Grid + Selected Day Agenda */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-rose-200/70 bg-white overflow-hidden">
          {viewMode === 'month' && (
            <>
              <div className="grid grid-cols-7 border-b border-rose-100 bg-rose-50/40 text-center text-xs font-semibold text-zinc-600">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="py-2.5">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-rose-100/80">
                {monthCells.map((cell) => {
                  const dayEvents = eventsByDate[cell.iso] || [];
                  const isSelected = cell.iso === selectedDateStr;
                  const isToday = cell.iso === toIsoDate(new Date());
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDateStr(cell.iso)}
                      className={`min-h-[96px] p-2 text-left align-top transition-colors ${
                        isSelected
                          ? 'bg-rose-50/70'
                          : cell.inMonth
                          ? 'bg-white hover:bg-rose-50/30'
                          : 'bg-zinc-50/60 text-zinc-400'
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-mono-tabular font-semibold ${
                          isToday
                            ? 'bg-gradient-to-br from-orange-500 to-rose-500 text-white'
                            : isSelected
                            ? 'text-rose-700'
                            : 'text-zinc-700'
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>
                      <div className="mt-1 space-y-1">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className="truncate rounded bg-orange-100/80 px-1.5 py-0.5 text-[11px] font-medium text-orange-900"
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="text-[11px] font-medium text-zinc-500">
                            +{dayEvents.length - 2} more
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {viewMode === 'week' && (
            <div className="divide-y divide-zinc-200">
              {weekDays.map((day) => {
                const dayEvs = eventsByDate[day.iso] || [];
                const isSelected = day.iso === selectedDateStr;
                return (
                  <div
                    key={day.iso}
                    onClick={() => setSelectedDateStr(day.iso)}
                    className={`cursor-pointer p-4 transition-colors ${
                      isSelected ? 'bg-orange-50/50' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-900">
                        {day.date.toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span className="text-xs font-mono-tabular text-zinc-500">
                        {dayEvs.length} {dayEvs.length === 1 ? 'event' : 'events'}
                      </span>
                    </div>
                    {dayEvs.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {dayEvs.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-zinc-900">{ev.title}</span>
                            <span className="font-mono-tabular text-zinc-500">
                              {new Date(ev.start_time).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              –{' '}
                              {new Date(ev.end_time).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="p-6 space-y-4">
              {selectedDayEvents.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-semibold text-zinc-900">
                    No events scheduled on {selectedDateStr}
                  </p>
                  <button
                    type="button"
                    onClick={() => onCreateEvent(selectedDateStr)}
                    className="mt-3 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Schedule Event
                  </button>
                </div>
              ) : (
                selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900">{ev.title}</h3>
                      <p className="mt-0.5 text-xs font-mono-tabular text-zinc-500">
                        {new Date(ev.start_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(ev.end_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {ev.category} · {ev.priority} priority
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRescheduleEvent(ev)}
                        className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditEvent(ev)}
                        className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right Side: Daily Agenda Inspector */}
        <aside className="lg:col-span-4 rounded-2xl border border-rose-200/70 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-rose-100 pb-4">
            <div>
              <p className="text-xs font-medium text-rose-600">Daily Agenda</p>
              <h3 className="font-display text-base font-bold text-zinc-900 font-mono-tabular">
                {selectedDateStr}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onCreateEvent(selectedDateStr)}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              + Add
            </button>
          </div>

          <div className="overflow-hidden rounded-lg border border-zinc-200 aspect-[4/3] w-full bg-zinc-100">
            <SmartImage
              src="/src/assets/images/calendar_planning_visual_1797243203263.jpg"
              alt="Minimalist white and orange desk calendar stand"
              fallbackTitle="Daily Agenda"
              className="h-full w-full object-cover"
            />
          </div>

          <div>
            <h4 className="text-xs font-semibold text-zinc-500">Scheduled Events</h4>
            {selectedDayEvents.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">No events on this date.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {selectedDayEvents.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-zinc-200 p-3.5">
                    <p className="text-sm font-semibold text-zinc-900">{ev.title}</p>
                    <p className="mt-1 text-xs font-mono-tabular text-zinc-500">
                      {new Date(ev.start_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(ev.end_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {ev.priority}
                    </p>
                    {ev.location && (
                      <p className="mt-0.5 text-xs text-zinc-500">{ev.location}</p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => onRescheduleEvent(ev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-700"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditEvent(ev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {onSetAlarm && (
                        <button
                          type="button"
                          onClick={() => onSetAlarm(ev)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                        >
                          <AlarmClock className="h-3.5 w-3.5" />
                          Alarm
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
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

          <div className="border-t border-zinc-200 pt-4">
            <h4 className="text-xs font-semibold text-zinc-500">Tasks Due This Day</h4>
            {selectedDayTasks.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">No tasks due on this date.</p>
            ) : (
              <div className="mt-2 divide-y divide-zinc-100">
                {selectedDayTasks.map((t) => (
                  <div key={t.id} className="py-2">
                    <p className="text-xs font-semibold text-zinc-900">{t.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      {t.priority} priority · {t.status}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
