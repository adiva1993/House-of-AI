"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkText } from "@/lib/moderation";
import { CHAT_BUCKET, MAX_CHAT_FILE_BYTES, MAX_CHAT_FILES, MAX_MESSAGE_LENGTH } from "@/lib/chat";
import type { ActionResult } from "@/lib/types";

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  return { supabase, userId };
}

/** Opens (or creates) the chat with another person and goes to it. */
export async function startConversation(otherId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(otherId);
  if (!id.success) return { ok: false, error: "That person couldn't be found." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const { data, error } = await supabase.rpc("start_conversation", { other: id.data });
  if (error || !data) {
    return {
      ok: false,
      error: error?.message.includes("accepting messages")
        ? "This person isn't accepting messages from you."
        : "Couldn't open the chat. Please try again.",
    };
  }
  redirect(`/messages/${data}`);
}

const attachmentSchema = z.object({
  path: z.string().min(1).max(400),
  kind: z.enum(["image", "video", "audio", "file"]),
  name: z.string().min(1).max(255),
  mime_type: z.string().max(255),
  size_bytes: z.number().int().min(0).max(MAX_CHAT_FILE_BYTES),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
});

const sendSchema = z
  .object({
    conversationId: z.uuid(),
    body: z.string().max(MAX_MESSAGE_LENGTH, "Messages can be up to 4,000 characters."),
    attachments: z.array(attachmentSchema).max(MAX_CHAT_FILES, `Up to ${MAX_CHAT_FILES} files per message.`),
  })
  .refine((m) => m.body.trim().length > 0 || m.attachments.length > 0, {
    message: "Write a message or add a file.",
  });

export async function sendMessage(
  input: z.input<typeof sendSchema>,
): Promise<ActionResult & { id?: string }> {
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const m = parsed.data;

  const moderation = checkText(m.body);
  if (!moderation.ok) return { ok: false, error: moderation.reason };

  const prefix = `${m.conversationId}/${userId}/`;
  if (m.attachments.some((a) => !a.path.startsWith(prefix))) {
    return { ok: false, error: "One of the files doesn't belong to this chat." };
  }

  const { data, error } = await supabase.rpc("send_message", {
    conv: m.conversationId,
    body: m.body.trim(),
    attachments: m.attachments,
  });
  if (error || !data) {
    return {
      ok: false,
      error: error?.message.includes("accepting messages")
        ? "You can't message this person right now."
        : "Couldn't send your message. Please try again.",
    };
  }
  return { ok: true, id: data };
}

/** Deletes one of your own messages for everyone, with its files. */
export async function unsendMessage(messageId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(messageId);
  if (!id.success) return { ok: false, error: "Message not found." };
  const { supabase, userId } = await currentUser();
  if (!userId) return { ok: false, error: "Please sign in again." };

  const { data: files } = await supabase
    .from("message_attachments")
    .select("path")
    .eq("message_id", id.data);
  const { data: deleted, error } = await supabase
    .from("messages")
    .delete()
    .eq("id", id.data)
    .eq("sender_id", userId)
    .select("id");
  if (error || !deleted?.length) return { ok: false, error: "Couldn't unsend that message." };

  const paths = (files ?? []).map((f) => f.path).filter((p) => p.split("/")[1] === userId);
  if (paths.length) await supabase.storage.from(CHAT_BUCKET).remove(paths);
  return { ok: true };
}

/** Removes a chat from your inbox. The other person keeps their copy. */
export async function deleteConversation(conversationId: string): Promise<void> {
  const id = z.uuid().safeParse(conversationId);
  if (id.success) {
    const supabase = await createClient();
    await supabase.rpc("clear_conversation", { conv: id.data });
  }
  redirect("/messages");
}
