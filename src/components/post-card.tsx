"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Globe2, Lock, MapPin, MessageCircle, Repeat2, ThumbsUp, Users, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Menu, type MenuItem } from "@/components/menu";
import { ReportDialog } from "@/components/report-dialog";
import { deletePost, setReaction, sharePost } from "@/app/actions/posts";
import { REACTIONS, REACTION_EMOJI, VISIBILITY_OPTIONS } from "@/lib/constants";
import { displayName, mediaUrl, timeAgo } from "@/lib/media";
import type { FeedPost, PostMedia, ReactionKind } from "@/lib/types";

const VISIBILITY_ICON = { public: Globe2, friends: Users, only_me: Lock } as const;

export function PostCard({ post, viewerId, index = 0 }: { post: FeedPost; viewerId: string; index?: number }) {
  const router = useRouter();
  const [myReaction, setMyReaction] = useState<ReactionKind | null>(post.myReaction);
  const [count, setCount] = useState(post.reactionCount);
  const [burst, setBurst] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [, start] = useTransition();
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isMine = post.author_id === viewerId;
  const VisIcon = VISIBILITY_ICON[post.visibility as keyof typeof VISIBILITY_ICON] ?? Users;

  function react(kind: ReactionKind | null) {
    const previous = myReaction;
    const previousCount = count;
    setPickerOpen(false);
    setMyReaction(kind);
    setCount(previousCount + (kind && !previous ? 1 : !kind && previous ? -1 : 0));
    if (kind) setBurst((b) => b + 1);
    start(async () => {
      const result = await setReaction(post.id, kind);
      if (!result.ok) {
        setMyReaction(previous);
        setCount(previousCount);
      }
    });
  }

  const menuItems: MenuItem[] = isMine
    ? [
        {
          label: "Delete post",
          danger: true,
          onSelect: () => {
            if (!confirm("Delete this post? This can't be undone.")) return;
            setDeleted(true);
            start(async () => {
              const result = await deletePost(post.id);
              if (!result.ok) setDeleted(false);
              else router.refresh();
            });
          },
        },
      ]
    : [{ label: "Report post", onSelect: () => setReportOpen(true) }];

  const topEmojis = (myReaction && !post.topReactions.includes(myReaction)
    ? [myReaction, ...post.topReactions].slice(0, 3)
    : post.topReactions.length
      ? post.topReactions
      : myReaction
        ? [myReaction]
        : []) as ReactionKind[];

  return (
    <AnimatePresence>
      {!deleted && (
        <motion.article
          layout
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, height: 0, marginBottom: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28, delay: Math.min(index, 6) * 0.04 }}
          className="glass rounded-card"
        >
          <header className="flex items-start gap-3 p-4 pb-2">
            <Link href={`/u/${post.author.username}`}>
              <Avatar profile={post.author} size={44} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="leading-snug">
                <Link href={`/u/${post.author.username}`} className="font-semibold hover:underline">
                  {displayName(post.author)}
                </Link>
                {post.feeling && (
                  <span className="text-muted">
                    {" "}is feeling {post.feeling_emoji} <span className="text-ink">{post.feeling}</span>
                  </span>
                )}
                {post.shared && <span className="text-muted"> shared a post</span>}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                <Link href={`/post/${post.id}`} className="hover:underline">
                  <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
                </Link>
                <span aria-hidden>·</span>
                <VisIcon className="h-3.5 w-3.5" aria-label={post.visibility} />
                {post.location && (
                  <>
                    <span aria-hidden>·</span>
                    <MapPin className="h-3.5 w-3.5" aria-hidden />
                    {post.location}
                  </>
                )}
              </p>
            </div>
            <Menu items={menuItems} label="Post options" />
          </header>

          {post.body && <p className="whitespace-pre-wrap break-words px-4 pb-3 text-[15px] leading-relaxed">{post.body}</p>}

          {post.media.length > 0 && <MediaGrid media={post.media} />}

          {post.shared && (
            <Link
              href={`/post/${post.shared.id}`}
              className="mx-4 mb-3 block overflow-hidden rounded-2xl border border-line bg-white/[0.03] transition-colors hover:bg-white/[0.06]"
            >
              <div className="flex items-center gap-2 p-3 pb-2">
                <Avatar profile={post.shared.author} size={28} />
                <span className="text-sm font-semibold">{displayName(post.shared.author)}</span>
                <span className="text-xs text-muted">{timeAgo(post.shared.created_at)}</span>
              </div>
              {post.shared.body && <p className="line-clamp-4 whitespace-pre-wrap px-3 pb-3 text-sm">{post.shared.body}</p>}
              {post.shared.media.length > 0 && <MediaGrid media={post.shared.media} compact />}
            </Link>
          )}
          {post.shared_post_id && !post.shared && (
            <p className="mx-4 mb-3 rounded-2xl border border-line p-3 text-sm text-muted">
              This post is no longer available.
            </p>
          )}

          <div className="flex items-center justify-between px-4 py-2 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              {count > 0 && (
                <>
                  <span className="flex -space-x-1">
                    {topEmojis.map((k) => (
                      <span key={k} className="flex h-5 w-5 items-center justify-center rounded-full bg-bg-2 text-xs ring-2 ring-bg-2">
                        {REACTION_EMOJI[k]}
                      </span>
                    ))}
                  </span>
                  <motion.span key={count} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                    {count}
                  </motion.span>
                </>
              )}
            </span>
            <span className="flex gap-3">
              {post.commentCount > 0 && (
                <Link href={`/post/${post.id}`} className="hover:underline">
                  {post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}
                </Link>
              )}
              {post.shareCount > 0 && (
                <span>
                  {post.shareCount} {post.shareCount === 1 ? "share" : "shares"}
                </span>
              )}
            </span>
          </div>

          <div className="mx-2 flex border-t border-line py-1">
            <div
              className="relative flex-1"
              onMouseEnter={() => {
                hoverTimer.current = setTimeout(() => setPickerOpen(true), 450);
              }}
              onMouseLeave={() => {
                if (hoverTimer.current) clearTimeout(hoverTimer.current);
                setPickerOpen(false);
              }}
            >
              <AnimatePresence>
                {pickerOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.9 }}
                    className="absolute -top-14 left-0 z-20 flex gap-1 rounded-full border border-line bg-bg-2 px-2 py-1.5 shadow-2xl"
                  >
                    {REACTIONS.map((r, i) => (
                      <motion.button
                        key={r.kind}
                        initial={{ y: 10, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: i * 0.03 }}
                        whileHover={{ scale: 1.35, y: -4 }}
                        className="text-2xl"
                        aria-label={r.label}
                        title={r.label}
                        onClick={() => react(r.kind)}
                      >
                        {r.emoji}
                      </motion.button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
              <button
                className={`relative flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition-colors hover:bg-white/5 ${
                  myReaction ? "text-coral" : "text-muted"
                }`}
                onClick={() => react(myReaction ? null : "like")}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setPickerOpen(true);
                }}
                aria-pressed={Boolean(myReaction)}
              >
                <motion.span
                  key={`${myReaction}-${burst}`}
                  initial={{ scale: myReaction ? 0.4 : 1 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 12 }}
                  className="flex"
                >
                  {myReaction ? (
                    <span className="text-lg leading-none">{REACTION_EMOJI[myReaction]}</span>
                  ) : (
                    <ThumbsUp className="h-5 w-5" aria-hidden />
                  )}
                </motion.span>
                {myReaction ? REACTIONS.find((r) => r.kind === myReaction)?.label : "Like"}
                <Burst trigger={burst} />
              </button>
            </div>
            <Link
              href={`/post/${post.id}#comments`}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium text-muted transition-colors hover:bg-white/5"
            >
              <MessageCircle className="h-5 w-5" aria-hidden /> Comment
            </Link>
            <button
              className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium text-muted transition-colors hover:bg-white/5"
              onClick={() => setShareOpen(true)}
            >
              <Repeat2 className="h-5 w-5" aria-hidden /> Share
            </button>
          </div>

          <ReportDialog target={{ type: "post", id: post.id }} open={reportOpen} onClose={() => setReportOpen(false)} />
          <ShareDialog postId={post.id} open={shareOpen} onClose={() => setShareOpen(false)} />
        </motion.article>
      )}
    </AnimatePresence>
  );
}

function Burst({ trigger }: { trigger: number }) {
  if (!trigger) return null;
  const particles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);
  return (
    <span key={trigger} className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      {particles.map((angle, i) => (
        <motion.span
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{ background: i % 2 ? "var(--sb-coral)" : "var(--sb-violet)" }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: Math.cos(angle) * 34, y: Math.sin(angle) * 22, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}

function MediaGrid({ media, compact = false }: { media: PostMedia[]; compact?: boolean }) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const video = media.find((m) => m.kind === "video");
  if (video) {
    return (
      <video
        src={mediaUrl(video.path) ?? undefined}
        controls
        playsInline
        preload="metadata"
        className={`w-full bg-black ${compact ? "max-h-72" : "max-h-[34rem]"}`}
      />
    );
  }
  const shown = media.slice(0, 4);
  const extra = media.length - shown.length;
  const cols = shown.length === 1 ? "grid-cols-1" : "grid-cols-2";

  return (
    <>
      <div className={`grid gap-0.5 ${cols}`}>
        {shown.map((m, i) => (
          <button
            key={m.id}
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setLightbox(i);
            }}
            className={`relative overflow-hidden bg-white/5 ${
              shown.length === 3 && i === 0 ? "row-span-2" : ""
            } ${shown.length === 1 ? (compact ? "max-h-72" : "max-h-[34rem]") : "aspect-square"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mediaUrl(m.path) ?? ""}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
            />
            {extra > 0 && i === shown.length - 1 && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-3xl font-bold">
                +{extra}
              </span>
            )}
          </button>
        ))}
      </div>
      <AnimatePresence>
        {lightbox !== null && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.preventDefault();
              setLightbox(null);
            }}
          >
            <button className="absolute right-4 top-4 rounded-full bg-white/10 p-2" aria-label="Close">
              <X className="h-6 w-6" />
            </button>
            <motion.img
              key={lightbox}
              src={mediaUrl(media[lightbox].path) ?? ""}
              alt=""
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="max-h-full max-w-full rounded-xl object-contain"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setLightbox((lightbox + 1) % media.length);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function ShareDialog({ postId, open, onClose }: { postId: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<"public" | "friends" | "only_me">("friends");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit() {
    start(async () => {
      const result = await sharePost({ postId, body, visibility });
      if (!result.ok) return setError(result.error);
      setBody("");
      onClose();
      router.refresh();
    });
  }

  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/post/${postId}`);
    onClose();
  }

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
            aria-label="Share post"
            className="w-full max-w-md rounded-3xl border border-line bg-bg-2 p-6"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-4 text-lg font-semibold">Share to your feed</h2>
            <textarea
              className="field"
              rows={3}
              placeholder="Say something about this..."
              value={body}
              maxLength={5000}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="mt-3 flex items-center gap-2">
              <select
                className="field w-auto"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                aria-label="Who can see this"
              >
                {VISIBILITY_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>{v.label}</option>
                ))}
              </select>
              <button className="btn btn-ghost ml-auto" onClick={copyLink}>Copy link</button>
              <button className="btn btn-primary" onClick={submit} disabled={pending}>Share</button>
            </div>
            {error && <p className="mt-2 text-sm text-coral">{error}</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
