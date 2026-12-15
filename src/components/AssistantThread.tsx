import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Heart,
  MessageCircleHeart,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, PendingConfirmation } from '../types/smarttask';

interface AssistantThreadProps {
  messages: ChatMessage[];
  pendingConfirmations: PendingConfirmation[];
  sending: boolean;
  error: string | null;
  compact?: boolean;
  onSendMessage: (message: string) => Promise<void> | void;
  onClearChat: () => void;
  onReviewConfirmation: (conf: PendingConfirmation) => void;
}

const STARTER_PROMPTS = [
  "What tasks or alarms do I have coming up?",
  'Draft a warm follow-up reply to my client',
  'Set an alarm for tomorrow at 08:30 AM',
  'Add a high priority task to review deliverables',
];

export function AssistantThread({
  messages,
  pendingConfirmations,
  sending,
  error,
  compact = false,
  onSendMessage,
  onClearChat,
  onReviewConfirmation,
}: AssistantThreadProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || sending) return;
    setDraft('');
    await onSendMessage(cleaned);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const cleaned = draft.trim();
      if (!cleaned || sending) return;
      setDraft('');
      void onSendMessage(cleaned);
    }
  };

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const resolveConfirmation = (msg: ChatMessage): PendingConfirmation | null => {
    if (!msg.suggested_confirmation_id) return msg.confirmation || null;
    const live = pendingConfirmations.find(
      (c) => c.confirmation_id === msg.suggested_confirmation_id
    );
    return live || msg.confirmation || null;
  };

  return (
    <div className="flex h-full flex-col">
      {/* Message List */}
      <div
        className={`flex-1 overflow-y-auto ${
          compact ? 'px-4 py-4 space-y-3' : 'px-6 py-5 space-y-4'
        }`}
      >
        {messages.length === 0 && !sending ? (
          <div className="flex h-full flex-col items-center justify-center py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-xs">
              <MessageCircleHeart className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-zinc-900">
              SmartTask AI Assistant
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              Send a message to ask about your tasks, calendar, and alarms, draft a polite reply, or ask me to set up a new schedule proposal for your confirmation.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-xl">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void onSendMessage(prompt)}
                  disabled={sending}
                  className="rounded-xl border border-rose-200/80 bg-[#fffaf8] px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:border-rose-300 hover:bg-rose-50/70 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const conf = !isUser ? resolveConfirmation(msg) : null;
              const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-gradient-to-r from-orange-600 to-rose-500 text-white shadow-xs'
                        : 'border border-rose-200/70 bg-[#fffaf8] text-zinc-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>

                    {!isUser && conf && (
                      <div className="mt-3 border-t border-rose-200/70 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-zinc-600 truncate max-w-xs">
                          {conf.summary}
                        </span>
                        {conf.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => onReviewConfirmation(conf)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Review &amp; Confirm
                          </button>
                        ) : (
                          <span className="text-xs font-semibold capitalize text-emerald-700">
                            {conf.status}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-2 px-1 text-[11px] text-zinc-400">
                    <span className="font-mono-tabular">{timeStr}</span>
                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-600"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy reply</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-2xl border border-rose-200/70 bg-[#fffaf8] px-4 py-3 text-xs text-zinc-600 flex items-center gap-2">
                  <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500 animate-bounce" />
                  <span>Thinking of a reply…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Error Bar */}
      {error && (
        <div className="mx-4 mb-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Message Input Composer */}
      <form
        onSubmit={handleSubmit}
        className={`border-t border-rose-100 bg-white ${compact ? 'p-3' : 'p-4 sm:px-6'}`}
      >
        <div className="flex items-end gap-2.5">
          <textarea
            rows={compact ? 2 : 2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write a message or ask for a reply, task, or alarm…"
            disabled={sending}
            className="flex-1 resize-none rounded-xl border border-rose-200 bg-[#fffaf8] px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-rose-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-400/20 disabled:opacity-60"
          />
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2.5 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                disabled={sending}
                title="Clear conversation"
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
