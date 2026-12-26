import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Flame, Hand, Heart, MessageCircle, Send, Smile, ThumbsUp, Tractor, X } from 'lucide-react';
import {
  QUICK_EMOJIS,
  multiplayerClient,
  useMultiplayer,
  type ChatMessage,
  type MultiplayerClient,
} from '../game/multiplayer';

function ReactionIcon({ id, className = 'h-4 w-4' }: { id: string; className?: string }) {
  switch (id) {
    case 'thumbs_up':
    case '👍':
      return <ThumbsUp className={`${className} text-sky-300`} />;
    case 'laugh':
    case '😂':
      return <Smile className={`${className} text-amber-300`} />;
    case 'tractor':
    case '🚜':
      return <Tractor className={`${className} text-emerald-300`} />;
    case 'flame':
    case '🔥':
      return <Flame className={`${className} text-orange-400`} />;
    case 'hand_wave':
    case '👋':
      return <Hand className={`${className} text-yellow-200`} />;
    case 'heart':
    case '❤️':
      return <Heart className={`${className} text-rose-400`} />;
    default:
      return <Smile className={`${className} text-emerald-300`} />;
  }
}

export interface ChatWidgetProps {
  client?: MultiplayerClient;
  className?: string;
}

const TOAST_DURATION_MS = 4500;
const CHAT_POS_STORAGE_KEY = 'molodetska_chat_pos_v1';
const LONG_PRESS_MS = 260;
const BTN_SIZE = 44;

interface ChatPos {
  x: number;
  y: number;
}

function clampChatPos(pos: ChatPos): ChatPos {
  const maxX = Math.max(8, (typeof window !== 'undefined' ? window.innerWidth : 360) - BTN_SIZE - 8);
  const maxY = Math.max(8, (typeof window !== 'undefined' ? window.innerHeight : 640) - BTN_SIZE - 8);
  return {
    x: Math.max(8, Math.min(maxX, pos.x)),
    y: Math.max(8, Math.min(maxY, pos.y)),
  };
}

function loadSavedChatPos(): ChatPos | null {
  try {
    const raw = window.localStorage.getItem(CHAT_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatPos>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return clampChatPos({ x: parsed.x, y: parsed.y });
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function ChatWidget({ client = multiplayerClient, className = '' }: ChatWidgetProps) {
  const { snapshot } = useMultiplayer(client);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<ChatMessage | null>(null);
  const [pos, setPos] = useState<ChatPos | null>(() => loadSavedChatPos());
  const [isDragging, setIsDragging] = useState(false);

  const lastSeenIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const dragOffsetRef = useRef<ChatPos>({ x: 0, y: 0 });
  const latestPosRef = useRef<ChatPos | null>(pos);

  useEffect(() => {
    latestPosRef.current = pos;
  }, [pos]);

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => (prev ? clampChatPos(prev) : null));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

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
      if (longPressTimerRef.current !== null) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const handleToggle = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadCount(0);
        setToast(null);
      }
      return next;
    });
  };

  const handleBtnPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    suppressClickRef.current = false;
    draggingRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      draggingRef.current = true;
      suppressClickRef.current = true;
      setIsDragging(true);
      const next = clampChatPos({ x: rect.left, y: rect.top });
      latestPosRef.current = next;
      setPos(next);
    }, LONG_PRESS_MS);
  };

  const handleBtnPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    const next = clampChatPos({
      x: e.clientX - dragOffsetRef.current.x,
      y: e.clientY - dragOffsetRef.current.y,
    });
    latestPosRef.current = next;
    setPos(next);
  };

  const endDrag = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (draggingRef.current) {
      draggingRef.current = false;
      setIsDragging(false);
      if (latestPosRef.current) {
        try {
          window.localStorage.setItem(CHAT_POS_STORAGE_KEY, JSON.stringify(latestPosRef.current));
        } catch {
          // Ignore storage errors
        }
      }
    }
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

  const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 640;
  const alignRight = pos ? pos.x > vw * 0.5 : true;
  const openBelow = pos ? pos.y < vh * 0.45 : false;

  const drawerPosClass = pos
    ? `fixed z-40 ${openBelow ? 'top-[52px]' : 'bottom-[52px]'} ${alignRight ? 'right-0' : 'left-0'}`
    : '';

  const wrapperClass = pos
    ? `pointer-events-auto fixed z-40 ${className}`
    : `pointer-events-auto fixed bottom-36 right-3 z-40 flex flex-col items-end gap-2 md:bottom-4 md:left-4 md:right-auto md:items-start ${className}`;

  const drawerEl = open && (
    <div
      className={`flex h-60 max-h-[58dvh] w-72 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-slate-900/96 text-white shadow-2xl sm:h-80 sm:w-80 ${
        pos ? (openBelow ? 'absolute top-[52px]' : 'absolute bottom-[52px]') : ''
      } ${pos ? (alignRight ? 'right-0' : 'left-0') : ''}`}
    >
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
                      <ReactionIcon id={msg.emoji} className="h-4 w-4 shrink-0" />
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
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 transition hover:bg-white/15 disabled:opacity-40"
            >
              <ReactionIcon id={item.emoji} className="h-4 w-4" />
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
  );

  void drawerPosClass;

  return (
    <div
      className={wrapperClass}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
    >
      {toast && !open && (
        <button
          type="button"
          onClick={handleToggle}
          className={`max-w-xs rounded-2xl border border-emerald-400/45 bg-slate-900/95 px-3.5 py-2 text-left text-xs text-white shadow-xl transition hover:bg-slate-800 ${
            pos
              ? `absolute w-max max-w-[min(18rem,calc(100vw-2rem))] ${openBelow ? 'top-[52px]' : 'bottom-[52px]'} ${alignRight ? 'right-0' : 'left-0'}`
              : ''
          }`}
        >
          <span className="font-semibold text-emerald-300">{toast.senderName}: </span>
          {toast.kind === 'emoji' && toast.emoji ? (
            <span className="inline-flex items-center gap-1">
              <ReactionIcon id={toast.emoji} className="h-3.5 w-3.5 shrink-0" /> {toast.text}
            </span>
          ) : (
            <span className="text-slate-100">{toast.text}</span>
          )}
        </button>
      )}

      {drawerEl}

      <button
        type="button"
        onClick={handleToggle}
        onPointerDown={handleBtnPointerDown}
        onPointerMove={handleBtnPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onContextMenu={(e) => e.preventDefault()}
        title="Натисніть — відкрити чат · Затисніть — перетягнути"
        className={`relative flex h-11 w-11 touch-none select-none items-center justify-center rounded-full border text-white shadow-lg backdrop-blur-md transition ${
          isDragging
            ? 'scale-110 cursor-grabbing border-emerald-300 bg-emerald-600/95 ring-4 ring-emerald-400/40'
            : 'cursor-grab border-white/20 bg-slate-900/85 hover:bg-emerald-600/90'
        }`}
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
