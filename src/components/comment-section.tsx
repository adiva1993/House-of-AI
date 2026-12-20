"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Send } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Menu, type MenuItem } from "@/components/menu";
import { ReportDialog } from "@/components/report-dialog";
import { addComment, deleteComment } from "@/app/actions/posts";
import { displayName, timeAgo } from "@/lib/media";
import type { CommentWithAuthor } from "@/lib/data";
import type { ProfileCard } from "@/lib/types";

export function CommentSection({
  postId,
  postAuthorId,
  comments,
  me,
}: {
  postId: string;
  postAuthorId: string;
  comments: CommentWithAuthor[];
  me: ProfileCard;
}) {
  const topLevel = comments.filter((c) => !c.parent_id);
  const replies = (id: string) => comments.filter((c) => c.parent_id === id);

  return (
    <section id="comments" className="glass rounded-card p-4">
      <h2 className="mb-4 font-semibold">
        Comments <span className="text-muted">({comments.length})</span>
      </h2>
      <CommentForm postId={postId} me={me} />
      <ul className="mt-5 space-y-4">
        <AnimatePresence initial={false}>
          {topLevel.map((c) => (
            <motion.li key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <CommentItem comment={c} postId={postId} postAuthorId={postAuthorId} me={me} canReply />
              {replies(c.id).length > 0 && (
                <ul className="ml-12 mt-3 space-y-3 border-l border-line pl-4">
                  {replies(c.id).map((r) => (
                    <li key={r.id}>
                      <CommentItem comment={r} postId={postId} postAuthorId={postAuthorId} me={me} />
                    </li>
                  ))}
                </ul>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {comments.length === 0 && <p className="mt-4 text-center text-sm text-muted">Be the first to comment.</p>}
    </section>
  );
}

function CommentItem({
  comment,
  postId,
  postAuthorId,
  me,
  canReply = false,
}: {
  comment: CommentWithAuthor;
  postId: string;
  postAuthorId: string;
  me: ProfileCard;
  canReply?: boolean;
}) {
  const router = useRouter();
  const [replying, setReplying] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [, start] = useTransition();
  const canDelete = comment.author.id === me.id || postAuthorId === me.id;

  const items: MenuItem[] = [];
  if (canDelete) {
    items.push({
      label: "Delete comment",
      danger: true,
      onSelect: () =>
        start(async () => {
          await deleteComment(comment.id, postId);
          router.refresh();
        }),
    });
  }
  if (comment.author.id !== me.id) items.push({ label: "Report comment", onSelect: () => setReportOpen(true) });

  return (
    <div className="flex gap-3">
      <Link href={`/u/${comment.author.username}`}>
        <Avatar profile={comment.author} size={36} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 rounded-2xl bg-white/[0.05] px-3.5 py-2">
            <Link href={`/u/${comment.author.username}`} className="text-sm font-semibold hover:underline">
              {displayName(comment.author)}
            </Link>
            <p className="whitespace-pre-wrap break-words text-sm">{comment.body}</p>
          </div>
          {items.length > 0 && <Menu items={items} label="Comment options" />}
        </div>
        <div className="mt-1 flex gap-3 px-2 text-xs text-muted">
          <span>{timeAgo(comment.created_at)}</span>
          {canReply && (
            <button className="font-semibold hover:text-ink" onClick={() => setReplying((r) => !r)}>
              Reply
            </button>
          )}
        </div>
        {replying && (
          <div className="mt-2">
            <CommentForm postId={postId} parentId={comment.id} me={me} autoFocus onDone={() => setReplying(false)} />
          </div>
        )}
      </div>
      <ReportDialog target={{ type: "comment", id: comment.id }} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}

function CommentForm({
  postId,
  parentId,
  me,
  autoFocus,
  onDone,
}: {
  postId: string;
  parentId?: string;
  me: ProfileCard;
  autoFocus?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    start(async () => {
      const result = await addComment({ postId, parentId: parentId ?? null, body });
      if (!result.ok) return setError(result.error);
      setBody("");
      setError(null);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex items-start gap-3">
      <Avatar profile={me} size={parentId ? 30 : 36} />
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <input
            className="field py-2"
            placeholder={parentId ? "Write a reply..." : "Write a comment..."}
            value={body}
            maxLength={2000}
            autoFocus={autoFocus}
            onChange={(e) => setBody(e.target.value)}
            aria-label={parentId ? "Reply" : "Comment"}
          />
          <button className="btn btn-primary px-3" disabled={pending || !body.trim()} aria-label="Send">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
        {error && <p className="mt-1 text-xs text-coral">{error}</p>}
      </div>
    </form>
  );
}
