"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkText } from "@/lib/moderation";
import type { ActionResult } from "@/lib/types";

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  return { supabase, userId };
}

const id = z.uuid();

function refresh() {
  revalidatePath("/", "layout");
}

export async function sendFriendRequest(otherId: string): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (userId === otherId) return { ok: false, error: "That's you!" };

  // If they already asked us, accept instead of sending a second request.
  const { data: incoming } = await supabase
    .from("friendships")
    .select("status")
    .eq("requester_id", otherId)
    .eq("addressee_id", userId)
    .maybeSingle();
  if (incoming) return acceptFriendRequest(otherId);

  const { error } = await supabase
    .from("friendships")
    .insert({ requester_id: userId, addressee_id: otherId });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't send the request." };
  refresh();
  return { ok: true };
}

export async function acceptFriendRequest(otherId: string): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase
    .from("friendships")
    .update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("requester_id", otherId)
    .eq("addressee_id", userId)
    .eq("status", "pending");
  if (error) return { ok: false, error: "Couldn't accept the request." };
  refresh();
  return { ok: true };
}

/** Declines, cancels or ends a friendship, whichever applies. */
export async function removeFriendship(otherId: string): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase
    .from("friendships")
    .delete()
    .or(
      `and(requester_id.eq.${userId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${userId})`,
    );
  if (error) return { ok: false, error: "Couldn't update the friendship." };
  refresh();
  return { ok: true };
}

export async function setFollow(otherId: string, follow: boolean): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = follow
    ? await supabase.from("follows").insert({ follower_id: userId, followee_id: otherId })
    : await supabase.from("follows").delete().eq("follower_id", userId).eq("followee_id", otherId);
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't update follow." };
  refresh();
  return { ok: true };
}

export async function setBlock(otherId: string, block: boolean): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (userId === otherId) return { ok: false, error: "You can't block yourself." };
  const { error } = block
    ? await supabase.from("blocks").insert({ blocker_id: userId, blocked_id: otherId })
    : await supabase.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", otherId);
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't update block." };
  refresh();
  return { ok: true };
}

export async function setMute(otherId: string, mute: boolean): Promise<ActionResult> {
  if (!id.safeParse(otherId).success) return { ok: false, error: "Unknown person." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = mute
    ? await supabase.from("mutes").insert({ muter_id: userId, muted_id: otherId })
    : await supabase.from("mutes").delete().eq("muter_id", userId).eq("muted_id", otherId);
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't update mute." };
  refresh();
  return { ok: true };
}

const scrapSchema = z.object({
  profileId: z.uuid(),
  body: z.string().trim().min(1, "Write your scrap first.").max(1000),
});

export async function writeScrap(input: z.input<typeof scrapSchema>): Promise<ActionResult> {
  const parsed = scrapSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const moderation = checkText(parsed.data.body);
  if (!moderation.ok) return { ok: false, error: moderation.reason };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase
    .from("scraps")
    .insert({ profile_id: parsed.data.profileId, author_id: userId, body: parsed.data.body });
  if (error) return { ok: false, error: "This person only accepts scraps from friends." };
  refresh();
  return { ok: true };
}

export async function deleteScrap(scrapId: string): Promise<ActionResult> {
  if (!id.safeParse(scrapId).success) return { ok: false, error: "Unknown scrap." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase.from("scraps").delete().eq("id", scrapId);
  if (error) return { ok: false, error: "Couldn't delete the scrap." };
  refresh();
  return { ok: true };
}

const reportSchema = z.object({
  targetType: z.enum(["post", "comment", "scrap", "profile"]),
  targetId: z.uuid(),
  reason: z.enum(["spam", "harassment", "hate", "nudity", "violence", "false_information", "other"]),
  details: z.string().max(1000).default(""),
});

export async function fileReport(input: z.input<typeof reportSchema>): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please pick a reason." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase.from("reports").insert({
    reporter_id: userId,
    target_type: parsed.data.targetType,
    target_id: parsed.data.targetId,
    reason: parsed.data.reason,
    details: parsed.data.details,
  });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't send the report." };
  return { ok: true };
}
