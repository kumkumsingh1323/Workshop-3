import { MessageCircleHeart, Trash2 } from 'lucide-react';
import { AssistantThread } from '../components/AssistantThread';
import type { ChatMessage, PendingConfirmation } from '../types/smarttask';

interface AssistantPageProps {
  messages: ChatMessage[];
  pendingConfirmations: PendingConfirmation[];
  sending: boolean;
  error: string | null;
  onSendMessage: (message: string) => Promise<void> | void;
  onClearChat: () => void;
  onReviewConfirmation: (conf: PendingConfirmation) => void;
}

export function AssistantPage({
  messages,
  pendingConfirmations,
  sending,
  error,
  onSendMessage,
  onClearChat,
  onReviewConfirmation,
}: AssistantPageProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">AI Assistant</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Message SmartTask AI for instant replies, schedule answers, drafted responses, or confirmed tasks and alarms.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-rose-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
            Clear Conversation
          </button>
        )}
      </div>

      <section className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white shadow-xs flex flex-col h-[calc(100vh-14rem)] min-h-[480px]">
        <div className="flex items-center justify-between border-b border-rose-100 px-6 py-3.5 bg-gradient-to-r from-white to-rose-50/40">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white">
              <MessageCircleHeart className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-zinc-900">SmartTask Chat</p>
              <p className="text-[11px] text-zinc-500">
                Connected to your live tasks, events, and day &amp; time alarms
              </p>
            </div>
          </div>
          <span className="font-mono-tabular text-xs text-zinc-500">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'}
          </span>
        </div>

        <div className="flex-1 min-h-0">
          <AssistantThread
            messages={messages}
            pendingConfirmations={pendingConfirmations}
            sending={sending}
            error={error}
            onSendMessage={onSendMessage}
            onClearChat={onClearChat}
            onReviewConfirmation={onReviewConfirmation}
          />
        </div>
      </section>
    </div>
  );
}
