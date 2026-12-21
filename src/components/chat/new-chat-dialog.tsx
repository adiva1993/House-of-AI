"use client";

import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Search, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/client";
import { startConversation } from "@/app/actions/messages";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

/** Pick a friend, or search anyone on SocialBird, to start a chat. */
export function NewChatDialog({
  open,
  onClose,
  friends,
  userId,
}: {
  open: boolean;
  onClose: () => void;
  friends: ProfileCard[];
  userId: string;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; people: ProfileCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, start] = useTransition();

  const q = query.trim().replace(/[%,()*\\]/g, "");
  const results = q.length >= 2 && found?.q === q ? found.people : null;

  useEffect(() => {
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      const { data } = await createClient()
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .not("username", "is", null)
        .neq("id", userId)
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .limit(12);
      setFound({ q, people: data ?? [] });
    }, 250);
    return () => clearTimeout(timer);
  }, [q, userId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  function choose(person: ProfileCard) {
    setError(null);
    setPendingId(person.id);
    start(async () => {
      // On success this navigates to the chat.
      const result = await startConversation(person.id);
      if (result && !result.ok) setError(result.error);
      setPendingId(null);
      if (result?.ok !== false) onClose();
    });
  }

  const people = results ?? friends;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="New message"
            className="glass w-full max-w-md rounded-card bg-bg-2/90 p-4"
            initial={{ y: 30, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 30, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">New message</h2>
              <button className="rounded-full p-1.5 hover:bg-white/10" onClick={onClose} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className="field pl-9!"
                placeholder="Search by name or @username"
                value={query}
                autoFocus
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search people"
              />
            </label>
            {error && <p className="mt-3 rounded-xl bg-coral/15 px-3 py-2 text-sm text-coral" role="alert">{error}</p>}
            <p className="mb-1 mt-4 px-1 text-xs font-semibold uppercase tracking-wide text-muted">
              {results ? "People" : "Friends"}
            </p>
            <ul className="max-h-80 overflow-y-auto">
              {people.length === 0 && (
                <li className="px-2 py-6 text-center text-sm text-muted">
                  {results ? "Nobody found." : "Search for someone to message."}
                </li>
              )}
              {people.map((p) => (
                <li key={p.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-white/5 disabled:opacity-60"
                    onClick={() => choose(p)}
                    disabled={pendingId !== null}
                  >
                    <Avatar profile={p} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{displayName(p)}</span>
                      <span className="block truncate text-xs text-muted">@{p.username}</span>
                    </span>
                    {pendingId === p.id && <Loader2 className="h-4 w-4 animate-spin" aria-label="Opening" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
