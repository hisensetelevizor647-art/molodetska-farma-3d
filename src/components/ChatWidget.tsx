import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import {
  QUICK_EMOJIS,
  multiplayerClient,
  useMultiplayer,
  type ChatMessage,
  type MultiplayerClient,
} from '../game/multiplayer';

export interface ChatWidgetProps {
  client?: MultiplayerClient;
  className?: string;
}

const TOAST_DURATION_MS = 4500;

export function ChatWidget({ client = multiplayerClient, className = '' }: ChatWidgetProps) {
  const { snapshot } = useMultiplayer(client);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<ChatMessage | null>(null);
  const lastSeenIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const latestMessage =
    snapshot.messages.length > 0 ? snapshot.messages[snapshot.messages.length - 1] : null;

  useEffect(() => {
    if (!latestMessage) {
      return;
    }
    if (lastSeenIdRef.current === latestMessage.id) {
      return;
    }
    const isInitialLoad = lastSeenIdRef.current === null;
    lastSeenIdRef.current = latestMessage.id;

    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (!isInitialLoad) {
      setUnreadCount((count) => count + 1);
      setToast(latestMessage);
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, TOAST_DURATION_MS);
    }
  }, [latestMessage, open]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadCount(0);
        setToast(null);
      }
      return next;
    });
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) {
      return;
    }
    void client.sendChatMessage(draft);
    setDraft('');
  };

  const handleEmoji = (emoji: string, label: string) => {
    void client.sendEmojiReaction(emoji, label);
  };

  const canSend = Boolean(snapshot.user);

  return (
    <div
      className={`pointer-events-auto fixed bottom-36 right-3 z-40 flex flex-col items-end gap-2 md:bottom-4 md:left-4 md:right-auto md:items-start ${className}`}
    >
      {toast && !open && (
        <button
          type="button"
          onClick={handleToggle}
          className="max-w-xs rounded-2xl border border-emerald-400/45 bg-slate-900/95 px-3.5 py-2 text-left text-xs text-white shadow-xl transition hover:bg-slate-800"
        >
          <span className="font-semibold text-emerald-300">{toast.senderName}: </span>
          {toast.kind === 'emoji' && toast.emoji ? (
            <span>
              <span className="text-base leading-none">{toast.emoji}</span> {toast.text}
            </span>
          ) : (
            <span className="text-slate-100">{toast.text}</span>
          )}
        </button>
      )}

      {open && (
        <div className="flex h-60 max-h-[58dvh] w-72 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-slate-900/96 text-white shadow-2xl sm:h-80 sm:w-80">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-emerald-300" />
              <span className="text-sm font-semibold">Чат</span>
              {snapshot.room && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                  {snapshot.room.code}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleToggle}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Згорнути чат"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2 text-xs">
            {snapshot.messages.length === 0 ? (
              <p className="py-8 text-center text-slate-400">
                Повідомлень поки немає. Надішліть привіт або емоцію!
              </p>
            ) : (
              snapshot.messages.map((msg) => {
                const isSelf = snapshot.user?.uid === msg.senderUid;
                if (msg.kind === 'system') {
                  return (
                    <div key={msg.id} className="text-center text-[11px] italic text-slate-400">
                      {msg.text}
                    </div>
                  );
                }
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                  >
                    <span className="mb-0.5 text-[10px] text-slate-400">{msg.senderName}</span>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-1.5 ${
                        isSelf
                          ? 'bg-emerald-600/80 text-white'
                          : 'border border-white/10 bg-white/10 text-slate-100'
                      }`}
                    >
                      {msg.kind === 'emoji' && msg.emoji ? (
                        <span className="flex items-center gap-1.5">
                          <span className="text-base leading-none">{msg.emoji}</span>
                          <span>{msg.text}</span>
                        </span>
                      ) : (
                        msg.text
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          <div className="border-t border-white/10 px-2.5 py-2">
            <div className="mb-2 flex items-center justify-between gap-1">
              {QUICK_EMOJIS.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  disabled={!canSend}
                  onClick={() => handleEmoji(item.emoji, item.label)}
                  title={item.label}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-base transition hover:bg-white/15 disabled:opacity-40"
                >
                  {item.emoji}
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-1.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={!canSend}
                placeholder={canSend ? 'Написати повідомлення...' : 'Увійдіть у мультиплеєр'}
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
                aria-label="Надіслати"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleToggle}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-slate-900/85 text-white shadow-lg backdrop-blur-md transition hover:bg-emerald-600/90"
        aria-label="Відкрити чат"
      >
        <MessageCircle className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
