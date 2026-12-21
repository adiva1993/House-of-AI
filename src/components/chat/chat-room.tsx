"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Download, Loader2, Lock, Upload, X } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Avatar } from "@/components/avatar";
import { Menu } from "@/components/menu";
import { ChatComposer, type ComposerHandle } from "@/components/chat/chat-composer";
import { MessageBubble } from "@/components/chat/message-bubble";
import { createClient } from "@/lib/supabase/client";
import { loadMessage, loadMessages } from "@/lib/chat-data";
import { deleteConversation, unsendMessage } from "@/app/actions/messages";
import { dayLabel, type ChatAttachment, type ChatMessage } from "@/lib/chat";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

export function ChatRoom({
  conversationId,
  me,
  peer,
  initialMessages,
  initialHasMore,
  peerLastReadAt,
  cantSendReason,
}: {
  conversationId: string;
  me: ProfileCard;
  peer: ProfileCard;
  initialMessages: ChatMessage[];
  initialHasMore: boolean;
  peerLastReadAt: string;
  cantSendReason: string | null;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerReadAt, setPeerReadAt] = useState(peerLastReadAt);
  const [peerTyping, setPeerTyping] = useState(false);
  const [lightbox, setLightbox] = useState<ChatAttachment | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const stickToBottom = useRef(true);
  const keepOffset = useRef<number | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const addMessage = useCallback((m: ChatMessage) => {
    setMessages((list) => {
      if (list.some((x) => x.id === m.id)) return list;
      return [...list, m].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  const markRead = useCallback(() => {
    if (document.visibilityState === "visible") {
      // Query builders only run when awaited or then-ed.
      createClient().rpc("mark_conversation_read", { conv: conversationId }).then(() => undefined);
    }
  }, [conversationId]);

  // Live updates for this chat: new messages, unsends, read receipts, typing.
  useEffect(() => {
    const supabase = createClient();
    markRead();
    const ch = supabase
      .channel(`room:${conversationId}`, { config: { broadcast: { self: false } } })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        async (payload) => {
          const row = payload.new as { id: string; sender_id: string };
          const full = await loadMessage(supabase, row.id);
          if (full) addMessage(full);
          if (row.sender_id !== me.id) {
            setPeerTyping(false);
            markRead();
          }
        },
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) setMessages((list) => list.filter((m) => m.id !== id));
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const row = payload.new as { user_id: string; last_read_at: string };
          if (row.user_id === peer.id) setPeerReadAt(row.last_read_at);
        },
      )
      .on("broadcast", { event: "typing" }, (payload) => {
        if ((payload.payload as { userId?: string }).userId !== peer.id) return;
        setPeerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPeerTyping(false), 3500);
      })
      .subscribe();
    channel.current = ch;

    const onVisible = () => markRead();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      channel.current = null;
      void supabase.removeChannel(ch);
    };
  }, [conversationId, me.id, peer.id, addMessage, markRead]);

  // Scroll: stay at the bottom for new messages, keep position when loading older ones.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (keepOffset.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffset.current;
      keepOffset.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, peerTyping]);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const page = await loadMessages(createClient(), conversationId, oldest.created_at);
    if (scroller.current) keepOffset.current = scroller.current.scrollHeight - scroller.current.scrollTop;
    setMessages((list) => [...page.messages.filter((m) => !list.some((x) => x.id === m.id)), ...list]);
    setHasMore(page.hasMore);
    setLoadingOlder(false);
  }

  async function onSent(id: string) {
    stickToBottom.current = true;
    const full = await loadMessage(createClient(), id);
    if (full) addMessage(full);
  }

  async function unsend(id: string) {
    if (!confirm("Unsend this message? It will be removed for both of you.")) return;
    const before = messages;
    setMessages((list) => list.filter((m) => m.id !== id));
    const result = await unsendMessage(id);
    if (!result.ok) {
      setMessages(before);
      setError(result.error);
    }
  }

  // The newest of my messages the other person has read gets "Seen".
  const seenId = useMemo(() => {
    const readAt = new Date(peerReadAt).getTime();
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.sender_id === me.id && new Date(m.created_at).getTime() <= readAt) return m.id;
    }
    return null;
  }, [messages, me.id, peerReadAt]);

  const canSend = cantSendReason === null;

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={(e) => {
        if (canSend && e.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragOver={(e) => {
        if (canSend && e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (canSend) composer.current?.addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <header className="flex items-center gap-3 border-b border-line px-3 py-2.5">
        <Link href="/messages" className="rounded-full p-2 text-muted hover:bg-white/10 md:hidden" aria-label="Back to chats">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        {peer.username ? (
          <Link href={`/u/${peer.username}`} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar profile={peer} size={42} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{displayName(peer)}</span>
              <span className="block truncate text-xs text-muted">
                {peerTyping ? <span className="text-sky">typing…</span> : `@${peer.username}`}
              </span>
            </span>
          </Link>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar profile={peer} size={42} />
            <span className="truncate font-semibold">{displayName(peer)}</span>
          </span>
        )}
        <Menu
          label="Chat options"
          items={[
            ...(peer.username
              ? [{ label: "View profile", onSelect: () => router.push(`/u/${peer.username}`) }]
              : []),
            {
              label: "Delete chat",
              danger: true,
              onSelect: () => {
                if (confirm("Delete this chat from your messages? The other person keeps their copy.")) {
                  void deleteConversation(conversationId);
                }
              },
            },
          ]}
        />
      </header>

      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2 sm:px-5"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
      >
        {hasMore ? (
          <div className="flex justify-center py-2">
            <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              Load earlier messages
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Avatar profile={peer} size={72} ring />
            <p className="font-semibold">{displayName(peer)}</p>
            <p className="flex items-center gap-1 text-xs text-muted">
              <Lock className="h-3 w-3" aria-hidden /> Only you two can see this chat and its files.
            </p>
          </div>
        )}

        <ul aria-live="polite">
          <AnimatePresence initial={false}>
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at);
              const gap = (a?: ChatMessage, b?: ChatMessage) =>
                !a || !b || a.sender_id !== b.sender_id ||
                Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) > 5 * 60 * 1000;
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <li className="my-4 flex justify-center" aria-hidden>
                      <span className="rounded-full bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-muted">
                        {dayLabel(m.created_at)}
                      </span>
                    </li>
                  )}
                  <MessageBubble
                    message={m}
                    mine={m.sender_id === me.id}
                    firstInGroup={newDay || gap(prev, m)}
                    lastInGroup={gap(m, next) || (next && dayLabel(next.created_at) !== dayLabel(m.created_at)) || false}
                    seen={m.id === seenId}
                    onUnsend={unsend}
                    onOpenImage={setLightbox}
                  />
                </Fragment>
              );
            })}
          </AnimatePresence>
          {peerTyping && (
            <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex">
              <span className="flex gap-1 rounded-3xl border border-line bg-white/[0.07] px-4 py-3" aria-label="Typing">
                {[0, 1, 2].map((d) => (
                  <motion.span
                    key={d}
                    className="h-2 w-2 rounded-full bg-muted"
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: d * 0.15 }}
                  />
                ))}
              </span>
            </motion.li>
          )}
        </ul>
      </div>

      {error && (
        <p className="mx-3 mb-1 rounded-xl bg-coral/15 px-3 py-2 text-sm text-coral" role="alert">
          {error}
        </p>
      )}

      {canSend ? (
        <ChatComposer
          ref={composer}
          conversationId={conversationId}
          userId={me.id}
          onSent={onSent}
          onTyping={() =>
            void channel.current?.send({ type: "broadcast", event: "typing", payload: { userId: me.id } })
          }
        />
      ) : (
        <p className="border-t border-line px-4 py-4 text-center text-sm text-muted">{cantSendReason}</p>
      )}

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-sky bg-bg/80 text-sky"
          >
            <Upload className="h-8 w-8" aria-hidden />
            <p className="font-semibold">Drop files to send them</p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightbox && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightbox(null)}
            role="dialog"
            aria-modal="true"
            aria-label={lightbox.name}
          >
            <div className="absolute right-4 top-4 flex gap-2">
              {lightbox.downloadUrl && (
                <a
                  href={lightbox.downloadUrl}
                  download={lightbox.name}
                  className="rounded-full bg-white/10 p-2.5 hover:bg-white/20"
                  aria-label="Download photo"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Download className="h-5 w-5" />
                </a>
              )}
              <button className="rounded-full bg-white/10 p-2.5 hover:bg-white/20" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <motion.img
              src={lightbox.url ?? undefined}
              alt={lightbox.name}
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              className="max-h-full max-w-full rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
