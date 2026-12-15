import { useEffect, useState } from 'react';
import { AlarmClock, Volume2, X } from 'lucide-react';
import type {
  AlarmDraftInput,
  AlarmRepeatRule,
  AlarmTone,
  TaskAlarm,
} from '../types/smarttask';
import { playAlarmToneOnce, unlockAudioOnUserGesture } from '../utils/alarmAudio';

interface AlarmFormModalProps {
  open: boolean;
  editingAlarm: TaskAlarm | null;
  prefill?: {
    title: string;
    notes?: string;
    alarmTimeIso?: string;
    linkedEntityType?: 'task' | 'event' | 'custom';
    linkedEntityId?: number | null;
  } | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: AlarmDraftInput, alarmId?: number) => void;
}

function toLocalDatetimeInput(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 15 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function AlarmFormModal({
  open,
  editingAlarm,
  prefill,
  busy,
  onClose,
  onSubmit,
}: AlarmFormModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [alarmLocal, setAlarmLocal] = useState('');
  const [leadMinutes, setLeadMinutes] = useState<number>(0);
  const [repeatRule, setRepeatRule] = useState<AlarmRepeatRule>('once');
  const [tone, setTone] = useState<AlarmTone>('warm_chime');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingAlarm) {
      setTitle(editingAlarm.title);
      setNotes(editingAlarm.notes);
      setAlarmLocal(toLocalDatetimeInput(editingAlarm.alarm_time));
      setLeadMinutes(editingAlarm.lead_minutes);
      setRepeatRule(editingAlarm.repeat_rule);
      setTone(editingAlarm.tone);
    } else if (prefill) {
      setTitle(prefill.title);
      setNotes(prefill.notes || '');
      setAlarmLocal(toLocalDatetimeInput(prefill.alarmTimeIso));
      setLeadMinutes(0);
      setRepeatRule('once');
      setTone('warm_chime');
    } else {
      setTitle('');
      setNotes('');
      setAlarmLocal(toLocalDatetimeInput(null));
      setLeadMinutes(0);
      setRepeatRule('once');
      setTone('warm_chime');
    }
    setFormError(null);
  }, [open, editingAlarm, prefill]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioOnUserGesture();

    if (!title.trim()) {
      setFormError('Alarm title is required.');
      return;
    }
    const parsed = new Date(alarmLocal);
    if (Number.isNaN(parsed.getTime())) {
      setFormError('Please select a valid day and time.');
      return;
    }

    onSubmit(
      {
        title: title.trim(),
        notes: notes.trim(),
        alarm_time: parsed.toISOString(),
        lead_minutes: leadMinutes,
        repeat_rule: repeatRule,
        tone,
        is_enabled: editingAlarm ? editingAlarm.is_enabled : true,
        linked_entity_type:
          editingAlarm?.linked_entity_type || prefill?.linkedEntityType || 'custom',
        linked_entity_id:
          editingAlarm?.linked_entity_id ?? prefill?.linkedEntityId ?? null,
      },
      editingAlarm?.id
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
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlarmClock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-900">
                {editingAlarm ? 'Edit Day & Time Alarm' : 'Set Day & Time Alarm'}
              </h2>
              <p className="text-xs text-zinc-500">
                Submits your alarm schedule for confirmation before saving.
              </p>
            </div>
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
            <label className="block text-xs font-semibold text-zinc-700">Alarm Label</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Morning Focus Session or Client Call"
              className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Day &amp; Time</label>
              <input
                type="datetime-local"
                value={alarmLocal}
                onChange={(e) => setAlarmLocal(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 font-mono-tabular focus:border-rose-400 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Trigger Lead Time</label>
              <select
                value={leadMinutes}
                onChange={(e) => setLeadMinutes(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none"
              >
                <option value={0}>At exact scheduled time</option>
                <option value={5}>5 minutes before</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Repeat Schedule</label>
              <select
                value={repeatRule}
                onChange={(e) => setRepeatRule(e.target.value as AlarmRepeatRule)}
                className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none"
              >
                <option value="once">Once on selected day</option>
                <option value="daily">Every day at this time</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Alarm Sound</label>
              <div className="mt-1.5 flex items-center gap-2">
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as AlarmTone)}
                  className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none"
                >
                  <option value="warm_chime">Warm Heart Chime</option>
                  <option value="gentle_bell">Gentle Bell</option>
                  <option value="soft_pulse">Soft Pulse</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioOnUserGesture();
                    playAlarmToneOnce(tone);
                  }}
                  title="Preview alarm tone"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reminder details or link to open when alarm rings..."
              className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none"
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
              {busy ? 'Preparing…' : 'Review Proposed Alarm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
