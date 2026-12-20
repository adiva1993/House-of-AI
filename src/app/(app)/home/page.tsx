import type { Metadata } from "next";
import Link from "next/link";
import { Feather } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { getHomeFeed } from "@/lib/data";
import { Composer } from "@/components/composer";
import { PostCard } from "@/components/post-card";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const me = await requireProfile();
  const { before } = await searchParams;
  const validBefore = before && !Number.isNaN(Date.parse(before)) ? before : undefined;
  const posts = await getHomeFeed(me.id, validBefore);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {!validBefore && <Composer me={me} />}
      {posts.length === 0 ? (
        <div className="glass rounded-card p-10 text-center">
          <Feather className="mx-auto mb-3 h-10 w-10 text-sky" aria-hidden />
          <h2 className="text-lg font-semibold">{validBefore ? "You're all caught up" : "Your feed is waiting"}</h2>
          <p className="mt-1 text-muted">
            {validBefore
              ? "There's nothing older to show."
              : "Share your first post, or add friends to see what they're up to."}
          </p>
          <Link href="/friends" className="btn btn-primary mt-5">Find friends</Link>
        </div>
      ) : (
        <>
          {posts.map((post, i) => (
            <PostCard key={post.id} post={post} viewerId={me.id} index={i} />
          ))}
          {posts.length >= 20 && (
            <div className="flex justify-center py-4">
              <Link
                href={`/home?before=${encodeURIComponent(posts[posts.length - 1].created_at)}`}
                className="btn btn-ghost"
              >
                Show older posts
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
