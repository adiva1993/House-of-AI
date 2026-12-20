"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkText } from "@/lib/moderation";
import { MAX_PHOTOS } from "@/lib/constants";
import type { ActionResult, ReactionKind } from "@/lib/types";

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  return { supabase, userId };
}

const mediaSchema = z.object({
  path: z.string().min(1).max(300),
  kind: z.enum(["image", "video"]),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

const createPostSchema = z
  .object({
    body: z.string().max(5000).default(""),
    feeling: z.string().max(40).nullable().optional(),
    feelingEmoji: z.string().max(16).nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    visibility: z.enum(["public", "friends", "only_me"]),
    media: z.array(mediaSchema).max(MAX_PHOTOS).default([]),
    tags: z.array(z.uuid()).max(20).default([]),
  })
  .refine((p) => p.body.trim().length > 0 || p.media.length > 0 || p.feeling, {
    message: "Write something, add a photo or video, or share a feeling.",
  })
  .refine((p) => p.media.filter((m) => m.kind === "video").length <= 1, {
    message: "You can add one video per post.",
  })
  .refine(
    (p) => !(p.media.some((m) => m.kind === "video") && p.media.some((m) => m.kind === "image")),
    { message: "A post can have photos or one video, not both." },
  );

export type CreatePostInput = z.input<typeof createPostSchema>;

export async function createPost(input: CreatePostInput): Promise<ActionResult & { id?: string }> {
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };

  const p = parsed.data;
  const moderation = checkText(p.body);
  if (!moderation.ok) return { ok: false, error: moderation.reason };
  if (p.media.some((m) => !m.path.startsWith(`${userId}/`))) {
    return { ok: false, error: "One of the uploads doesn't belong to you." };
  }

  const { data: post, error } = await supabase
    .from("posts")
    .insert({
      author_id: userId,
      body: p.body.trim(),
      feeling: p.feeling || null,
      feeling_emoji: p.feelingEmoji || null,
      location: p.location || null,
      visibility: p.visibility,
    })
    .select("id")
    .single();
  if (error || !post) return { ok: false, error: "Couldn't publish your post. Please try again." };

  if (p.media.length) {
    const { error: mediaError } = await supabase.from("post_media").insert(
      p.media.map((m, i) => ({
        post_id: post.id,
        kind: m.kind,
        path: m.path,
        position: i,
        width: m.width ?? null,
        height: m.height ?? null,
      })),
    );
    if (mediaError) {
      await supabase.from("posts").delete().eq("id", post.id);
      return { ok: false, error: "Couldn't attach your photos or video. Please try again." };
    }
  }

  if (p.tags.length) {
    // Tagging is limited to friends by the database; ignore any that fail.
    await supabase.from("post_tags").insert(p.tags.map((t) => ({ post_id: post.id, user_id: t })));
  }

  revalidatePath("/home");
  return { ok: true, id: post.id };
}

export async function deletePost(postId: string): Promise<ActionResult> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { data: media } = await supabase.from("post_media").select("path").eq("post_id", postId);
  const { error } = await supabase.from("posts").delete().eq("id", postId).eq("author_id", userId);
  if (error) return { ok: false, error: "Couldn't delete the post." };
  const paths = (media ?? []).map((m) => m.path).filter((p) => p.startsWith(`${userId}/`));
  if (paths.length) await supabase.storage.from("media").remove(paths);
  revalidatePath("/home");
  return { ok: true };
}

const reactionKinds = ["like", "love", "laugh", "wow", "sad", "angry"] as const;

/** Sets the viewer's reaction on a post, or removes it when kind is null. */
export async function setReaction(postId: string, kind: ReactionKind | null): Promise<ActionResult> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (!z.uuid().safeParse(postId).success) return { ok: false, error: "Unknown post." };

  if (kind === null) {
    await supabase.from("reactions").delete().eq("post_id", postId).eq("user_id", userId);
    return { ok: true };
  }
  if (!reactionKinds.includes(kind)) return { ok: false, error: "Unknown reaction." };
  const { error } = await supabase
    .from("reactions")
    .upsert({ post_id: postId, user_id: userId, kind }, { onConflict: "post_id,user_id" });
  if (error) return { ok: false, error: "Couldn't save your reaction." };
  return { ok: true };
}

const commentSchema = z.object({
  postId: z.uuid(),
  parentId: z.uuid().nullable().optional(),
  body: z.string().trim().min(1, "Write a comment first.").max(2000),
});

export async function addComment(input: z.input<typeof commentSchema>): Promise<ActionResult> {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const moderation = checkText(parsed.data.body);
  if (!moderation.ok) return { ok: false, error: moderation.reason };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };

  const { error } = await supabase.from("comments").insert({
    post_id: parsed.data.postId,
    parent_id: parsed.data.parentId ?? null,
    author_id: userId,
    body: parsed.data.body,
  });
  if (error) return { ok: false, error: "Couldn't post your comment." };
  revalidatePath(`/post/${parsed.data.postId}`);
  return { ok: true };
}

export async function deleteComment(commentId: string, postId: string): Promise<ActionResult> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase.from("comments").delete().eq("id", commentId);
  if (error) return { ok: false, error: "Couldn't delete the comment." };
  revalidatePath(`/post/${postId}`);
  return { ok: true };
}

const shareSchema = z.object({
  postId: z.uuid(),
  body: z.string().max(5000).default(""),
  visibility: z.enum(["public", "friends", "only_me"]),
});

export async function sharePost(input: z.input<typeof shareSchema>): Promise<ActionResult> {
  const parsed = shareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const moderation = checkText(parsed.data.body);
  if (!moderation.ok) return { ok: false, error: moderation.reason };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };

  // Sharing a share points at the original post.
  const { data: original } = await supabase
    .from("posts")
    .select("id, shared_post_id")
    .eq("id", parsed.data.postId)
    .maybeSingle();
  if (!original) return { ok: false, error: "That post isn't available to share." };

  const { error } = await supabase.from("posts").insert({
    author_id: userId,
    body: parsed.data.body.trim(),
    visibility: parsed.data.visibility,
    shared_post_id: original.shared_post_id ?? original.id,
  });
  if (error) return { ok: false, error: "Couldn't share the post." };
  revalidatePath("/home");
  return { ok: true };
}
