import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, HeartHandshake, X } from 'lucide-react';
import type { PendingConfirmation } from '../types/smarttask';

interface ConfirmationModalProps {
  confirmation: PendingConfirmation | null;
  busy: boolean;
  errorMessage: string | null;
  onConfirm: (confirmationId: string) => void;
  onCancel: (confirmationId: string) => void;
  onDismiss: () => void;
}

const DISPLAY_FIELDS: Record<string, string> = {
  title: 'Title',
  summary: 'Summary',
  description: 'Description',
  notes: 'Notes',
  category: 'Category',
  priority: 'Priority',
  status: 'Status',
  due_date: 'Due Date',
  alarm_time: 'Alarm Day & Time',
  lead_minutes: 'Remind Before (min)',
  repeat_rule: 'Repeat',
  tone: 'Alarm Sound',
  is_enabled: 'Enabled',
  start_time: 'Start Time',
  end_time: 'End Time',
  location: 'Location',
  timezone: 'Timezone',
  all_day: 'All Day',
};

function formatFieldValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (
    typeof val === 'string' &&
    (key.includes('date') || key.includes('time') || key.endsWith('_at'))
  ) {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return String(val);
}

export function ConfirmationModal({
  confirmation,
  busy,
  errorMessage,
  onConfirm,
  onCancel,
  onDismiss,
}: ConfirmationModalProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!confirmation) return;
    const updateTimer = () => {
      const diffMs = new Date(confirmation.expires_at).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(diffMs / 1000)));
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [confirmation]);

  if (!confirmation) return null;

  const isDelete = confirmation.action === 'delete';
  const isCreate = confirmation.action === 'create';
  const orig = confirmation.original_data || {};
  const prop = confirmation.proposed_data || {};

  const visibleKeys = Object.keys(DISPLAY_FIELDS).filter(
    (k) => k in orig || k in prop
  );

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const expired = secondsLeft <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmation-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-rose-100 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isDelete
                  ? 'bg-red-50 text-red-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              {isDelete ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <HeartHandshake className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-rose-600">
                Loving Care Safety Gate · {confirmation.entity_type.replace('_', ' ')} ·{' '}
                {confirmation.action}
              </p>
              <h2
                id="confirmation-modal-title"
                className="mt-0.5 font-display text-lg font-bold text-zinc-900"
              >
                {confirmation.summary}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          <p className="text-sm text-zinc-600">
            No changes have been saved yet. Review the proposed state below and choose{' '}
            <strong className="font-semibold text-zinc-900">Confirm & Apply</strong> to commit
            this operation, or <strong className="font-semibold text-zinc-900">Cancel</strong> to
            leave your existing data untouched.
          </p>

          {errorMessage && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          {/* Comparison Table */}
          <div className="overflow-hidden rounded-lg border border-zinc-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <tr>
                  <th className="px-4 py-2.5 w-32">Field</th>
                  {!isCreate && <th className="px-4 py-2.5">Current Value</th>}
                  <th className="px-4 py-2.5">
                    {isDelete ? 'Action Outcome' : 'Proposed Value'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 bg-white">
                {visibleKeys.map((key) => {
                  const origFormatted = formatFieldValue(key, orig[key]);
                  const propFormatted = isDelete
                    ? 'Record will be permanently deleted'
                    : formatFieldValue(key, prop[key]);
                  const changed = !isCreate && !isDelete && origFormatted !== propFormatted;

                  return (
                    <tr key={key} className={changed ? 'bg-orange-50/40' : ''}>
                      <td className="px-4 py-2.5 font-medium text-zinc-700">
                        {DISPLAY_FIELDS[key]}
                      </td>
                      {!isCreate && (
                        <td className="px-4 py-2.5 text-zinc-500">
                          {origFormatted}
                        </td>
                      )}
                      <td
                        className={`px-4 py-2.5 ${
                          isDelete
                            ? 'font-medium text-red-600'
                            : changed
                            ? 'font-semibold text-orange-700'
                            : 'text-zinc-900'
                        }`}
                      >
                        {isDelete && key !== visibleKeys[0] ? 'Removed' : propFormatted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="font-mono-tabular">
              Request ID: {confirmation.confirmation_id.slice(0, 8)}…
            </span>
            <span className="flex items-center gap-1.5 font-mono-tabular">
              <Clock className="h-3.5 w-3.5 text-orange-600" />
              {expired
                ? 'Confirmation window expired'
                : `Expires in ${mins}:${secs.toString().padStart(2, '0')}`}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-rose-100 bg-rose-50/30 px-5 py-3.5 sm:px-6 sm:py-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(confirmation.confirmation_id)}
            className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancel Change
          </button>
          <button
            type="button"
            disabled={busy || expired}
            onClick={() => onConfirm(confirmation.confirmation_id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition-all disabled:opacity-50 whitespace-nowrap shrink-0 ${
              isDelete
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-gradient-to-r from-orange-600 to-rose-500 hover:from-orange-700 hover:to-rose-600'
            }`}
          >
            <Check className="h-4 w-4" />
            {busy ? 'Applying…' : isDelete ? 'Confirm Delete' : 'Confirm & Apply'}
          </button>
        </div>
      </div>
    </div>
  );
}
