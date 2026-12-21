"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { MessageCirclePlus, Search } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import { createClient } from "@/lib/supabase/client";
import { displayName, timeAgo } from "@/lib/media";
import type { InboxItem } from "@/lib/chat";
import type { ProfileCard } from "@/lib/types";

/**
 * Two-pane messenger: the chat list on the left and the open chat on the
 * right. On phones only one pane shows at a time.
 */
export function MessengerShell({
  inbox,
  friends,
  userId,
  children,
}: {
  inbox: InboxItem[];
  friends: ProfileCard[];
  userId: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [newOpen, setNewOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const inChat = pathname !== "/messages";
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the chat list fresh when messages arrive or are unsent.
  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 400);
    };
    const channel = supabase
      .channel(`inbox:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, refresh)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_members", filter: `user_id=eq.${userId}` },
        refresh,
      )
      .subscribe();
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [router, userId]);

  const q = filter.trim().toLowerCase();
  const shown = q
    ? inbox.filter((c) => `${c.peer.display_name} ${c.peer.username ?? ""}`.toLowerCase().includes(q))
    : inbox;

  return (
    <div className="glass flex h-[calc(100dvh-10.5rem)] overflow-hidden rounded-card lg:h-[calc(100dvh-3.75rem)]">
      <section
        className={`w-full shrink-0 flex-col border-line md:flex md:w-80 md:border-r ${inChat ? "hidden" : "flex"}`}
        aria-label="Chats"
      >
        <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h1 className="text-xl font-bold">Messages</h1>
          <button
            className="btn btn-primary px-3 py-2 text-sm"
            onClick={() => setNewOpen(true)}
            aria-label="New message"
          >
            <MessageCirclePlus className="h-4 w-4" aria-hidden />
            New
          </button>
        </header>
        <div className="px-4 pb-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              className="field py-2! pl-9! text-sm"
              placeholder="Search chats"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Search chats"
            />
          </label>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {shown.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted">
              {inbox.length === 0 ? (
                <>
                  No chats yet.
                  <button className="mt-3 block w-full text-sky hover:underline" onClick={() => setNewOpen(true)}>
                    Start a conversation
                  </button>
                </>
              ) : (
                "No chats match your search."
              )}
            </li>
          )}
          {shown.map((c) => {
            const active = pathname === `/messages/${c.conversationId}`;
            return (
              <li key={c.conversationId}>
                <Link
                  href={`/messages/${c.conversationId}`}
                  className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${
                    active ? "" : "hover:bg-white/5"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId="chat-active"
                      className="absolute inset-0 -z-10 rounded-2xl border border-white/10 bg-white/[0.08]"
                      transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    />
                  )}
                  <Avatar profile={c.peer} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={`truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{displayName(c.peer)}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted">{timeAgo(c.lastMessageAt)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`truncate text-sm ${c.unread ? "text-ink" : "text-muted"}`}>
                        {c.lastFromMe && "You: "}
                        {c.preview}
                      </span>
                      {c.unread > 0 && (
                        <span className="ml-auto min-w-5 shrink-0 rounded-full bg-coral px-1.5 text-center text-xs font-bold leading-5 text-white">
                          {c.unread > 99 ? "99+" : c.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={`min-w-0 flex-1 flex-col md:flex ${inChat ? "flex" : "hidden"}`}>{children}</section>
      <NewChatDialog open={newOpen} onClose={() => setNewOpen(false)} friends={friends} userId={userId} />
    </div>
  );
}
