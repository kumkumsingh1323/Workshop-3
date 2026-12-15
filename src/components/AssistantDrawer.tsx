import { useState } from 'react';
import { MessageCircleHeart, Minimize2 } from 'lucide-react';
import { AssistantThread } from './AssistantThread';
import type { ChatMessage, PendingConfirmation } from '../types/smarttask';

interface AssistantDrawerProps {
  messages: ChatMessage[];
  pendingConfirmations: PendingConfirmation[];
  sending: boolean;
  error: string | null;
  onSendMessage: (message: string) => Promise<void> | void;
  onClearChat: () => void;
  onReviewConfirmation: (conf: PendingConfirmation) => void;
}

export function AssistantDrawer({
  messages,
  pendingConfirmations,
  sending,
  error,
  onSendMessage,
  onClearChat,
  onReviewConfirmation,
}: AssistantDrawerProps) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:from-orange-700 hover:to-rose-600 whitespace-nowrap shrink-0"
      >
        <MessageCircleHeart className="h-4 w-4" />
        AI Chat
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-30 w-[calc(100vw-2rem)] max-w-md h-[520px] max-h-[75vh] rounded-2xl border border-rose-200 bg-white shadow-2xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-rose-100 bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <MessageCircleHeart className="h-4 w-4" />
          <span className="font-display text-sm font-bold">SmartTask AI Assistant</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Minimize AI chat"
          className="rounded-lg p-1 text-white/90 hover:bg-white/20"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0">
        <AssistantThread
          messages={messages}
          pendingConfirmations={pendingConfirmations}
          sending={sending}
          error={error}
          compact
          onSendMessage={onSendMessage}
          onClearChat={onClearChat}
          onReviewConfirmation={onReviewConfirmation}
        />
      </div>
    </div>
  );
}
