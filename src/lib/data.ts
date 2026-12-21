import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FeedPost, Post, PostMedia, ProfileCard, ReactionKind } from "@/lib/types";
import { attachmentLabel, type InboxItem } from "@/lib/chat";

const CARD = "id, username, display_name, avatar_url";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Adds authors, media, counts and the viewer's reaction to raw post rows. */
export async function hydratePosts(
  supabase: Supabase,
  posts: Post[],
  viewerId: string,
): Promise<FeedPost[]> {
  if (posts.length === 0) return [];

  const sharedIds = [...new Set(posts.map((p) => p.shared_post_id).filter(Boolean))] as string[];
  const { data: sharedRows } = sharedIds.length
    ? await supabase.from("posts").select("*").in("id", sharedIds)
    : { data: [] as Post[] };
  const shared = sharedRows ?? [];

  const allPosts = [...posts, ...shared];
  const postIds = posts.map((p) => p.id);
  const allIds = allPosts.map((p) => p.id);
  const authorIds = [...new Set(allPosts.map((p) => p.author_id))];

  const [authorsRes, mediaRes, statsRes, reactionsRes] = await Promise.all([
    supabase.from("profiles").select(CARD).in("id", authorIds),
    supabase.from("post_media").select("*").in("post_id", allIds).order("position"),
    supabase.from("post_stats").select("*").in("post_id", postIds),
    supabase.from("reactions").select("post_id, user_id, kind").in("post_id", postIds),
  ]);

  const authors = new Map<string, ProfileCard>((authorsRes.data ?? []).map((a) => [a.id, a]));
  const media = new Map<string, PostMedia[]>();
  for (const m of mediaRes.data ?? []) {
    const list = media.get(m.post_id) ?? [];
    list.push(m);
    media.set(m.post_id, list);
  }
  const stats = new Map((statsRes.data ?? []).map((s) => [s.post_id, s]));
  const reactionsByPost = new Map<string, { user_id: string; kind: string }[]>();
  for (const r of reactionsRes.data ?? []) {
    const list = reactionsByPost.get(r.post_id) ?? [];
    list.push(r);
    reactionsByPost.set(r.post_id, list);
  }
  const sharedById = new Map(shared.map((s) => [s.id, s]));

  const unknownAuthor = (id: string): ProfileCard => ({
    id,
    username: null,
    display_name: "SocialBird user",
    avatar_url: null,
  });

  return posts.map((p) => {
    const reactions = reactionsByPost.get(p.id) ?? [];
    const counts = new Map<string, number>();
    for (const r of reactions) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
    const topReactions = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k as ReactionKind);
    const s = stats.get(p.id);
    const sharedPost = p.shared_post_id ? sharedById.get(p.shared_post_id) : undefined;

    return {
      ...p,
      author: authors.get(p.author_id) ?? unknownAuthor(p.author_id),
      media: media.get(p.id) ?? [],
      reactionCount: Number(s?.reaction_count ?? reactions.length),
      commentCount: Number(s?.comment_count ?? 0),
      shareCount: Number(s?.share_count ?? 0),
      topReactions,
      myReaction: (reactions.find((r) => r.user_id === viewerId)?.kind as ReactionKind) ?? null,
      shared: sharedPost
        ? {
            ...sharedPost,
            author: authors.get(sharedPost.author_id) ?? unknownAuthor(sharedPost.author_id),
            media: media.get(sharedPost.id) ?? [],
          }
        : null,
    };
  });
}

export async function getHomeFeed(viewerId: string, before?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("home_feed", {
    before: before ?? new Date().toISOString(),
    page_size: 20,
  });
  if (error) throw error;
  return hydratePosts(supabase, data ?? [], viewerId);
}

export async function getProfilePosts(profileId: string, viewerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("author_id", profileId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return hydratePosts(supabase, data ?? [], viewerId);
}

export async function getPost(postId: string, viewerId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("posts").select("*").eq("id", postId).maybeSingle();
  if (!data) return null;
  const [post] = await hydratePosts(supabase, [data], viewerId);
  return post;
}

export type CommentWithAuthor = {
  id: string;
  body: string;
  created_at: string;
  parent_id: string | null;
  author: ProfileCard;
};

export async function getComments(postId: string): Promise<CommentWithAuthor[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("comments")
    .select(`id, body, created_at, parent_id, author:profiles!comments_author_id_fkey(${CARD})`)
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(200);
  return (data ?? []) as unknown as CommentWithAuthor[];
}

export type Relationship = {
  friendship: "none" | "friends" | "request_sent" | "request_received";
  following: boolean;
  blockedByMe: boolean;
  mutedByMe: boolean;
};

export async function getRelationship(viewerId: string, otherId: string): Promise<Relationship> {
  const supabase = await createClient();
  const [friendRes, followRes, blockRes, muteRes] = await Promise.all([
    supabase
      .from("friendships")
      .select("requester_id, addressee_id, status")
      .or(
        `and(requester_id.eq.${viewerId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${viewerId})`,
      )
      .maybeSingle(),
    supabase
      .from("follows")
      .select("follower_id")
      .eq("follower_id", viewerId)
      .eq("followee_id", otherId)
      .maybeSingle(),
    supabase
      .from("blocks")
      .select("blocker_id")
      .eq("blocker_id", viewerId)
      .eq("blocked_id", otherId)
      .maybeSingle(),
    supabase
      .from("mutes")
      .select("muter_id")
      .eq("muter_id", viewerId)
      .eq("muted_id", otherId)
      .maybeSingle(),
  ]);

  let friendship: Relationship["friendship"] = "none";
  const f = friendRes.data;
  if (f?.status === "accepted") friendship = "friends";
  else if (f?.requester_id === viewerId) friendship = "request_sent";
  else if (f) friendship = "request_received";

  return {
    friendship,
    following: Boolean(followRes.data),
    blockedByMe: Boolean(blockRes.data),
    mutedByMe: Boolean(muteRes.data),
  };
}

/** Accepted friends of a user, as profile cards. */
export async function getFriends(userId: string, limit = 60): Promise<ProfileCard[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .limit(limit);
  const ids = (data ?? []).map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
  if (ids.length === 0) return [];
  const { data: profiles } = await supabase.from("profiles").select(CARD).in("id", ids);
  return profiles ?? [];
}

export async function getUnreadNotificationCount(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
}

export async function getPendingRequestCount(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("friendships")
    .select("requester_id", { count: "exact", head: true })
    .eq("addressee_id", userId)
    .eq("status", "pending");
  return count ?? 0;
}

/** People you may know: recent members who are not yet connected to you. */
export async function getSuggestions(userId: string): Promise<ProfileCard[]> {
  const supabase = await createClient();
  const { data: links } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
  const exclude = new Set<string>([userId]);
  for (const l of links ?? []) {
    exclude.add(l.requester_id);
    exclude.add(l.addressee_id);
  }
  const { data } = await supabase
    .from("profiles")
    .select(CARD)
    .not("username", "is", null)
    .order("created_at", { ascending: false })
    .limit(20);
  return (data ?? []).filter((p) => !exclude.has(p.id)).slice(0, 5);
}

/** The signed-in user's chats, newest first. */
export async function getInbox(viewerId: string): Promise<InboxItem[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_conversations");
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const { data: people } = await supabase
    .from("profiles")
    .select(CARD)
    .in("id", [...new Set(rows.map((r) => r.peer_id))]);
  const byId = new Map((people ?? []).map((p) => [p.id, p]));
  return rows.map((r) => ({
    conversationId: r.conversation_id,
    // Blocked people's profiles are hidden by the database.
    peer: byId.get(r.peer_id) ?? { id: r.peer_id, username: null, display_name: "SocialBird user", avatar_url: null },
    lastMessageAt: r.last_message_at,
    preview: r.last_body?.trim() || attachmentLabel(r.last_attachment_kind, r.last_attachment_count),
    lastFromMe: r.last_sender_id === viewerId,
    unread: r.unread_count,
  }));
}

export async function getUnreadMessageCount() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("unread_message_count");
  return data ?? 0;
}
