import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { getComments, getPost } from "@/lib/data";
import { PostCard } from "@/components/post-card";
import { CommentSection } from "@/components/comment-section";

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await requireProfile();
  const post = await getPost(id, me.id);
  if (!post) notFound();
  const comments = await getComments(id);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PostCard post={post} viewerId={me.id} />
      <CommentSection postId={post.id} postAuthorId={post.author_id} comments={comments} me={me} />
    </div>
  );
}
