import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AlarmTone,
  CalendarEvent,
  Task,
  TaskAlarm,
} from '../types/smarttask';
import { unlockAudioOnUserGesture } from '../utils/alarmAudio';

interface AlarmsPageProps {
  alarms: TaskAlarm[];
  tasks: Task[];
  events: CalendarEvent[];
  loading: boolean;
  soundEnabled: boolean;
  autoLeadMinutes: number;
  onToggleSound: () => void;
  onChangeAutoLead: (mins: number) => void;
  onCreateAlarm: () => void;
  onCreateAlarmForItem: (item: {
    title: string;
    notes: string;
    alarmTimeIso: string;
    linkedEntityType: 'task' | 'event';
    linkedEntityId: number;
  }) => void;
  onEditAlarm: (alarm: TaskAlarm) => void;
  onToggleAlarm: (alarm: TaskAlarm) => void;
  onDeleteAlarm: (alarm: TaskAlarm) => void;
  onTestAlarm: (tone: AlarmTone) => void;
}

const TONE_LABELS: Record<AlarmTone, string> = {
  warm_chime: 'Warm Heart Chime',
  gentle_bell: 'Gentle Bell',
  soft_pulse: 'Soft Pulse',
};

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  if (diff <= 0 && diff > -60_000) return 'Ringing window';
  if (diff <= -60_000) return 'Passed';
  const totalMins = Math.floor(diff / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `In ${days}d ${hours}h`;
  if (hours > 0) return `In ${hours}h ${mins}m`;
  if (mins > 0) return `In ${mins}m`;
  const secs = Math.max(1, Math.floor(diff / 1000));
  return `In ${secs}s`;
}

export function getNextOccurrenceMs(alarm: TaskAlarm, nowMs: number): number {
  const base = new Date(alarm.alarm_time);
  const baseMs = base.getTime();
  if (alarm.repeat_rule === 'once') {
    return baseMs - alarm.lead_minutes * 60_000;
  }

  // Compute next daily or weekday trigger matching base local hours/minutes
  const candidate = new Date(nowMs);
  candidate.setHours(base.getHours(), base.getMinutes(), 0, 0);

  for (let offset = 0; offset < 8; offset++) {
    const check = new Date(candidate.getTime() + offset * 24 * 60 * 60 * 1000);
    const dayOfWeek = check.getDay(); // 0 = Sun, 6 = Sat
    if (alarm.repeat_rule === 'weekdays' && (dayOfWeek === 0 || dayOfWeek === 6)) {
      continue;
    }
    const triggerMs = check.getTime() - alarm.lead_minutes * 60_000;
    if (triggerMs >= nowMs - 55_000) {
      return triggerMs;
    }
  }
  return baseMs - alarm.lead_minutes * 60_000;
}

export function AlarmsPage({
  alarms,
  tasks,
  events,
  loading,
  soundEnabled,
  autoLeadMinutes,
  onToggleSound,
  onChangeAutoLead,
  onCreateAlarm,
  onCreateAlarmForItem,
  onEditAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onTestAlarm,
}: AlarmsPageProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nowDate = new Date(nowMs);

  const scheduledAutoItems = useMemo(() => {
    const taskItems = tasks
      .filter((t) => t.status !== 'Completed' && Boolean(t.due_date))
      .map((t) => ({
        uid: `task-${t.id}`,
        kind: 'task' as const,
        id: t.id,
        title: t.title,
        subtitle: `${t.category} · ${t.priority} priority`,
        targetIso: t.due_date as string,
      }));

    const eventItems = events.map((ev) => ({
      uid: `event-${ev.id}`,
      kind: 'event' as const,
      id: ev.id,
      title: ev.title,
      subtitle: `${ev.category}${ev.location ? ` · ${ev.location}` : ''}`,
      targetIso: ev.start_time,
    }));

    return [...taskItems, ...eventItems]
      .filter((item) => new Date(item.targetIso).getTime() >= nowMs - 2 * 60 * 60 * 1000)
      .sort((a, b) => a.targetIso.localeCompare(b.targetIso));
  }, [tasks, events, nowMs]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">
            Day &amp; Time Alarms
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Live alarm alerts for scheduled tasks, calendar events, and custom recurring times.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockAudioOnUserGesture();
              onToggleSound();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              soundEnabled
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            {soundEnabled ? 'Sound On' : 'Sound Muted'}
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudioOnUserGesture();
              onTestAlarm('warm_chime');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-orange-50 whitespace-nowrap shrink-0"
          >
            <BellRing className="h-4 w-4 text-orange-600" />
            Test Alarm
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudioOnUserGesture();
              onCreateAlarm();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Set Alarm
          </button>
        </div>
      </div>

      {/* Live Digital Clock & Auto-Alarm Settings */}
      <section className="rounded-2xl border border-rose-200/70 bg-gradient-to-br from-white via-[#fffaf8] to-rose-50/50 p-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-xs">
            <AlarmClock className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-rose-600">
              {nowDate.toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
            <p className="font-mono-tabular text-3xl font-bold text-zinc-900">
              {nowDate.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <label className="text-xs font-semibold text-zinc-700">
            Auto-Alarm Lead Time for Tasks &amp; Events
          </label>
          <select
            value={autoLeadMinutes}
            onChange={(e) => onChangeAutoLead(Number(e.target.value))}
            className="rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 focus:border-rose-400 focus:outline-none"
          >
            <option value={0}>Ring at exact scheduled time</option>
            <option value={5}>Ring 5 minutes before</option>
            <option value={15}>Ring 15 minutes before</option>
            <option value={30}>Ring 30 minutes before</option>
          </select>
        </div>
      </section>

      {/* Custom Persistent Day & Time Alarms */}
      <section className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white">
        <div className="flex items-center justify-between border-b border-rose-100 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">
              Custom Scheduled Alarms
            </h2>
            <p className="text-xs text-zinc-500">
              Saved to your account with repeat schedule and tone preferences
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-rose-600">
            {alarms.filter((a) => a.is_enabled).length} active
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded bg-rose-50" />
            ))}
          </div>
        ) : alarms.length === 0 ? (
          <div className="p-10 text-center">
            <AlarmClock className="mx-auto h-7 w-7 text-rose-400" />
            <p className="mt-2 text-sm font-semibold text-zinc-900">No custom alarms set yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Add an alarm for any specific day &amp; time, or customize one from your scheduled tasks below.
            </p>
            <button
              type="button"
              onClick={onCreateAlarm}
              className="mt-4 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600"
            >
              Set First Alarm
            </button>
          </div>
        ) : (
          <div className="divide-y divide-rose-100">
            {alarms.map((alarm) => {
              const targetMs = getNextOccurrenceMs(alarm, nowMs);
              const alarmDate = new Date(alarm.alarm_time);
              return (
                <div
                  key={alarm.id}
                  className="flex flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-mono-tabular text-lg font-bold ${
                          alarm.is_enabled ? 'text-zinc-900' : 'text-zinc-400'
                        }`}
                      >
                        {alarmDate.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900">
                        {alarm.title}
                      </span>
                    </div>

                    {alarm.notes && (
                      <p className="mt-0.5 text-xs text-zinc-600">{alarm.notes}</p>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                      <span className="font-mono-tabular">
                        {alarmDate.toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{alarm.repeat_rule}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {alarm.lead_minutes === 0
                          ? 'Exact time'
                          : `${alarm.lead_minutes}m early`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{TONE_LABELS[alarm.tone]}</span>
                      {alarm.is_enabled && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular font-semibold text-rose-600">
                            {formatCountdown(targetMs, nowMs)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioOnUserGesture();
                        onToggleAlarm(alarm);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        alarm.is_enabled
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      {alarm.is_enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditAlarm(alarm)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlarm(alarm)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Auto-Synced Alarms from Tasks & Calendar Events */}
      <section className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white">
        <div className="border-b border-rose-100 px-6 py-4">
          <h2 className="font-display text-base font-bold text-zinc-900">
            Automatic Schedule Alarms (Tasks &amp; Events)
          </h2>
          <p className="text-xs text-zinc-500">
            Every upcoming task due time and calendar event automatically rings at its scheduled day &amp; time
          </p>
        </div>

        {scheduledAutoItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-zinc-500">
            No upcoming tasks or calendar events with scheduled times yet.
          </div>
        ) : (
          <div className="divide-y divide-rose-100">
            {scheduledAutoItems.map((item) => {
              const targetMs = new Date(item.targetIso).getTime() - autoLeadMinutes * 60_000;
              const dt = new Date(item.targetIso);
              return (
                <div
                  key={item.uid}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      {item.kind === 'task' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-orange-600" />
                      ) : (
                        <CalendarDays className="h-3.5 w-3.5 text-rose-500" />
                      )}
                      <span className="font-semibold text-zinc-700 capitalize">
                        {item.kind}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {dt.toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        at{' '}
                        {dt.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-semibold text-rose-600">
                        {formatCountdown(targetMs, nowMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-zinc-900">{item.title}</p>
                    <p className="text-xs text-zinc-500">{item.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onCreateAlarmForItem({
                        title: `${item.title} Alarm`,
                        notes: item.subtitle,
                        alarmTimeIso: item.targetIso,
                        linkedEntityType: item.kind,
                        linkedEntityId: item.id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
                  >
                    <AlarmClock className="h-3.5 w-3.5" />
                    Customize Alarm
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
