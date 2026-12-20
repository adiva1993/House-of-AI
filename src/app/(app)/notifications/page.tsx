import type { Metadata } from "next";
import Link from "next/link";
import { BellOff } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { FadeIn } from "@/components/fade-in";
import { displayName, timeAgo } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

const TEXT: Record<string, string> = {
  friend_request: "sent you a friend request",
  friend_accept: "accepted your friend request",
  follow: "started following you",
  scrap: "left a scrap on your scrapbook",
  reaction: "reacted to your post",
  comment: "commented on your post",
  reply: "replied to your comment",
  share: "shared your post",
  mention: "mentioned you",
  tag: "tagged you in a post",
};

type Row = {
  id: string;
  kind: string;
  post_id: string | null;
  read_at: string | null;
  created_at: string;
  actor: ProfileCard;
};

export default async function NotificationsPage() {
  const me = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, post_id, read_at, created_at, actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url)")
    .eq("user_id", me.id)
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as unknown as Row[];

  // Opening the page marks everything as read.
  if (rows.some((r) => !r.read_at)) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  }

  const hrefFor = (r: Row) =>
    r.post_id
      ? `/post/${r.post_id}`
      : r.kind === "friend_request"
        ? "/friends"
        : r.kind === "scrap"
          ? `/u/${me.username}?tab=scrapbook`
          : `/u/${r.actor.username}`;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-bold">Notifications</h1>
      {rows.length === 0 ? (
        <div className="glass rounded-card p-10 text-center">
          <BellOff className="mx-auto mb-3 h-8 w-8 text-muted" aria-hidden />
          <p className="text-muted">Nothing yet. Likes, comments and friend requests will show up here.</p>
        </div>
      ) : (
        <ul className="glass divide-y divide-line overflow-hidden rounded-card">
          {rows.map((r, i) => (
            <FadeIn key={r.id} delay={Math.min(i, 10) * 0.025}>
              <Link
                href={hrefFor(r)}
                className={`flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/5 ${r.read_at ? "" : "bg-brand/[0.08]"}`}
              >
                <Avatar profile={r.actor} size={44} />
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{displayName(r.actor)}</span> {TEXT[r.kind] ?? "did something"}
                  <span className="block text-xs text-muted">{timeAgo(r.created_at)}</span>
                </p>
                {!r.read_at && <span className="bg-brand-gradient h-2.5 w-2.5 rounded-full" aria-label="New" />}
              </Link>
            </FadeIn>
          ))}
        </ul>
      )}
    </div>
  );
}
