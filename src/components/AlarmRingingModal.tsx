import { useEffect, useState } from 'react';
import { AlarmClock, BellRing, Check, Clock, Volume2, VolumeX } from 'lucide-react';
import type { RingingAlarm } from '../types/smarttask';
import { startAlarmLoop, stopAlarmLoop } from '../utils/alarmAudio';

interface AlarmRingingModalProps {
  alarm: RingingAlarm | null;
  soundEnabled: boolean;
  onDismiss: (alarm: RingingAlarm) => void;
  onSnooze: (alarm: RingingAlarm, minutes: number) => void;
  onCompleteTask?: (taskId: number) => void;
}

export function AlarmRingingModal({
  alarm,
  soundEnabled,
  onDismiss,
  onSnooze,
  onCompleteTask,
}: AlarmRingingModalProps) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(false);
  }, [alarm?.key]);

  useEffect(() => {
    if (!alarm || !soundEnabled || muted) {
      stopAlarmLoop();
      return;
    }
    startAlarmLoop(alarm.tone);
    return () => {
      stopAlarmLoop();
    };
  }, [alarm, soundEnabled, muted]);

  if (!alarm) return null;

  const dt = new Date(alarm.scheduledAt);
  const formattedDay = dt.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const formattedTime = dt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-3 sm:p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ringing-alarm-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-rose-300 bg-white shadow-2xl">
        <div className="shrink-0 bg-gradient-to-r from-orange-600 to-rose-500 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
                <BellRing className="h-5 w-5 animate-bounce" />
              </div>
              <div>
                <p className="text-xs font-medium text-rose-100">
                  Scheduled Alarm · {alarm.source === 'task' ? 'Task Due' : alarm.source === 'event' ? 'Calendar Event' : 'Custom Alarm'}
                </p>
                <p className="font-mono-tabular text-sm font-bold">
                  {formattedDay} · {formattedTime}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute chime' : 'Mute chime'}
              className="rounded-lg bg-white/15 p-2 text-white hover:bg-white/25"
            >
              {muted || !soundEnabled ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
          <div>
            <h2
              id="ringing-alarm-title"
              className="font-display text-xl font-bold text-zinc-900"
            >
              {alarm.title}
            </h2>
            {alarm.notes && (
              <p className="mt-1.5 text-sm text-zinc-600">{alarm.notes}</p>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50/50 px-3.5 py-2.5 text-xs text-zinc-600">
            <AlarmClock className="h-4 w-4 text-rose-500 shrink-0" />
            <span>
              Triggered for your scheduled time ({formattedTime}). Choose to snooze or dismiss.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onSnooze(alarm, 5)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-rose-50"
            >
              <Clock className="h-3.5 w-3.5 text-rose-500" />
              Snooze 5m
            </button>
            <button
              type="button"
              onClick={() => onSnooze(alarm, 10)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-rose-50"
            >
              <Clock className="h-3.5 w-3.5 text-orange-500" />
              Snooze 10m
            </button>
          </div>

          {alarm.source === 'task' && onCompleteTask && (
            <button
              type="button"
              onClick={() => {
                onDismiss(alarm);
                onCompleteTask(alarm.sourceId);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Check className="h-4 w-4" />
              Mark Task Completed (Confirm)
            </button>
          )}

          <button
            type="button"
            onClick={() => onDismiss(alarm)}
            className="w-full rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:from-orange-700 hover:to-rose-600"
          >
            Dismiss Alarm
          </button>
        </div>
      </div>
    </div>
  );
}
