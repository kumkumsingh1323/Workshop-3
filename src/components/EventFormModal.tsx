import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CalendarEvent, EventDraftInput, TaskPriority } from '../types/smarttask';

interface EventFormModalProps {
  open: boolean;
  editingEvent: CalendarEvent | null;
  rescheduleOnly?: boolean;
  defaultDateStr?: string;
  userTimezone: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (
    payload: EventDraftInput,
    eventId?: number,
    rescheduleOnly?: boolean
  ) => void;
}

const EVENT_CATEGORIES = ['Meeting', 'Deep Work', 'Review', 'Deadline', 'Personal'];

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function EventFormModal({
  open,
  editingEvent,
  rescheduleOnly = false,
  defaultDateStr,
  userTimezone,
  busy,
  onClose,
  onSubmit,
}: EventFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Meeting');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      setTitle(editingEvent.title);
      setDescription(editingEvent.description);
      setLocation(editingEvent.location);
      setCategory(editingEvent.category || 'Meeting');
      setPriority(editingEvent.priority || 'Medium');
      setStartLocal(toLocalDatetimeInput(editingEvent.start_time));
      setEndLocal(toLocalDatetimeInput(editingEvent.end_time));
      setAllDay(editingEvent.all_day);
    } else {
      const baseDate = defaultDateStr || new Date().toISOString().slice(0, 10);
      setTitle('');
      setDescription('');
      setLocation('');
      setCategory('Meeting');
      setPriority('Medium');
      setStartLocal(`${baseDate}T09:00`);
      setEndLocal(`${baseDate}T10:00`);
      setAllDay(false);
    }
    setFormError(null);
  }, [open, editingEvent, defaultDateStr]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleOnly && !title.trim()) {
      setFormError('Event title is required.');
      return;
    }
    const startDate = new Date(startLocal);
    const endDate = new Date(endLocal);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('Please provide valid start and end timestamps.');
      return;
    }
    if (endDate <= startDate) {
      setFormError('End time must be strictly after start time.');
      return;
    }

    onSubmit(
      {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        category,
        priority,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        timezone: userTimezone || 'UTC',
        all_day: allDay,
      },
      editingEvent?.id,
      rescheduleOnly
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
              {rescheduleOnly
                ? 'Reschedule Event'
                : editingEvent
                ? 'Edit Event'
                : 'Schedule Event'}
            </h2>
            <p className="text-xs text-zinc-500">
              Submits a schedule proposal for your confirmation before applying.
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

          {!rescheduleOnly && (
            <>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Event Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Product Roadmap Review"
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  required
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
                    {EVENT_CATEGORIES.map((cat) => (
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
                  <label className="block text-xs font-semibold text-zinc-700">Location / Link</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Room 4B or Meet"
                    className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda or preparation notes..."
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {rescheduleOnly && editingEvent && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
              Rescheduling <span className="font-semibold text-zinc-900">{editingEvent.title}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Start Time</label>
              <input
                type="datetime-local"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 font-mono-tabular focus:border-orange-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">End Time</label>
              <input
                type="datetime-local"
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 font-mono-tabular focus:border-orange-500 focus:outline-none"
                required
              />
            </div>
          </div>

          {!rescheduleOnly && (
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
              />
              All-day event
            </label>
          )}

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
