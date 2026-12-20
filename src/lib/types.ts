import type { Database } from "@/lib/database.types";

type Tables = Database["public"]["Tables"];
export type Profile = Tables["profiles"]["Row"];
// can_view_post is a computed column (a function), not stored data.
export type Post = Omit<Tables["posts"]["Row"], "can_view_post">;
export type PostMedia = Tables["post_media"]["Row"];
export type Comment = Tables["comments"]["Row"];
export type Scrap = Tables["scraps"]["Row"];
export type Notification = Tables["notifications"]["Row"];

export type ProfileCard = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

export type ReactionKind = "like" | "love" | "laugh" | "wow" | "sad" | "angry";

export type FeedPost = Post & {
  author: ProfileCard;
  media: PostMedia[];
  reactionCount: number;
  commentCount: number;
  shareCount: number;
  topReactions: ReactionKind[];
  myReaction: ReactionKind | null;
  shared: (Post & { author: ProfileCard; media: PostMedia[] }) | null;
};

export type ActionResult = { ok: true } | { ok: false; error: string };
