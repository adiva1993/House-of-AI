"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Trash2 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { deleteScrap, writeScrap } from "@/app/actions/social";
import { displayName, timeAgo } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

export type ScrapWithAuthor = { id: string; body: string; created_at: string; author: ProfileCard };

export function Scrapbook({
  profileId,
  me,
  scraps,
  canWrite,
  isOwner,
}: {
  profileId: string;
  me: ProfileCard;
  scraps: ScrapWithAuthor[];
  canWrite: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const result = await writeScrap({ profileId, body });
      if (!result.ok) return setError(result.error);
      setBody("");
      setError(null);
      router.refresh();
    });
  }

  function remove(id: string) {
    setHidden((h) => new Set(h).add(id));
    start(async () => {
      const result = await deleteScrap(id);
      if (!result.ok) setHidden((h) => { const n = new Set(h); n.delete(id); return n; });
    });
  }

  const visible = scraps.filter((s) => !hidden.has(s.id));

  return (
    <section className="space-y-4">
      {canWrite ? (
        <form onSubmit={submit} className="glass rounded-card p-4">
          <div className="flex gap-3">
            <Avatar profile={me} size={40} />
            <textarea
              className="field resize-none"
              rows={2}
              placeholder={isOwner ? "Write a note on your own scrapbook..." : "Leave a scrap..."}
              value={body}
              maxLength={1000}
              onChange={(e) => setBody(e.target.value)}
              aria-label="Scrap"
            />
          </div>
          {error && <p className="mt-2 text-sm text-coral">{error}</p>}
          <div className="mt-3 flex justify-end">
            <button className="btn btn-primary" disabled={pending || !body.trim()}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Post scrap
            </button>
          </div>
        </form>
      ) : (
        <p className="glass rounded-card p-4 text-center text-sm text-muted">
          Only friends can leave scraps here.
        </p>
      )}
      <ul className="space-y-3">
        <AnimatePresence initial={false}>
          {visible.map((s, i) => (
            <motion.li
              key={s.id}
              layout
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 8) * 0.03 } }}
              exit={{ opacity: 0, height: 0 }}
              className="glass flex gap-3 rounded-card p-4"
            >
              <Link href={`/u/${s.author.username}`}>
                <Avatar profile={s.author} size={40} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <Link href={`/u/${s.author.username}`} className="font-semibold hover:underline">
                    {displayName(s.author)}
                  </Link>
                  <span className="text-muted"> · {timeAgo(s.created_at)}</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{s.body}</p>
              </div>
              {(isOwner || s.author.id === me.id) && (
                <button
                  className="self-start rounded-full p-2 text-muted hover:bg-white/10 hover:text-coral"
                  onClick={() => remove(s.id)}
                  aria-label="Delete scrap"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {visible.length === 0 && <p className="text-center text-sm text-muted">No scraps yet.</p>}
    </section>
  );
}
