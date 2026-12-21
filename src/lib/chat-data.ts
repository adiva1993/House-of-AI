// Loading messages and signing private file links. Works with either the
// server or the browser Supabase client; row-level security applies to both.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import {
  CHAT_BUCKET,
  MESSAGE_PAGE_SIZE,
  SIGNED_URL_SECONDS,
  type AttachmentKind,
  type ChatAttachment,
  type ChatMessage,
} from "@/lib/chat";

type Client = SupabaseClient<Database>;
type AttachmentRow = Database["public"]["Tables"]["message_attachments"]["Row"];

async function signAttachments(supabase: Client, rows: AttachmentRow[]): Promise<ChatAttachment[]> {
  if (rows.length === 0) return [];
  const bucket = supabase.storage.from(CHAT_BUCKET);
  const { data: signed } = await bucket.createSignedUrls(
    rows.map((r) => r.path),
    SIGNED_URL_SECONDS,
  );
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  // Files that aren't shown inline get a link that downloads them under their
  // original name, so they never open as a web page.
  const downloads = await Promise.all(
    rows.map(async (r) => {
      const { data } = await bucket.createSignedUrl(r.path, SIGNED_URL_SECONDS, { download: r.name });
      return [r.id, data?.signedUrl ?? null] as const;
    }),
  );
  const downloadById = new Map(downloads);

  return rows.map((r) => ({
    id: r.id,
    message_id: r.message_id,
    kind: r.kind as AttachmentKind,
    path: r.path,
    name: r.name,
    mime_type: r.mime_type,
    size_bytes: Number(r.size_bytes),
    width: r.width,
    height: r.height,
    position: r.position,
    url: r.kind === "file" ? null : (urls.get(r.path) ?? null),
    downloadUrl: downloadById.get(r.id) ?? null,
  }));
}

/** Messages in a chat, oldest first. Pass `before` to load earlier ones. */
export async function loadMessages(
  supabase: Client,
  conversationId: string,
  before?: string,
  limit = MESSAGE_PAGE_SIZE,
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  let query = supabase
    .from("messages")
    .select("id, conversation_id, sender_id, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (before) query = query.lt("created_at", before);
  const { data } = await query;
  const rows = data ?? [];
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse();
  return { messages: await withAttachments(supabase, page), hasMore };
}

/** One message by id, with its files (used for live updates). */
export async function loadMessage(supabase: Client, messageId: string): Promise<ChatMessage | null> {
  const { data } = await supabase
    .from("messages")
    .select("id, conversation_id, sender_id, body, created_at")
    .eq("id", messageId)
    .maybeSingle();
  if (!data) return null;
  const [message] = await withAttachments(supabase, [data]);
  return message;
}

async function withAttachments(
  supabase: Client,
  rows: Omit<ChatMessage, "attachments">[],
): Promise<ChatMessage[]> {
  if (rows.length === 0) return [];
  const { data } = await supabase
    .from("message_attachments")
    .select("*")
    .in(
      "message_id",
      rows.map((m) => m.id),
    )
    .order("position");
  const signed = await signAttachments(supabase, data ?? []);
  const byMessage = new Map<string, ChatAttachment[]>();
  for (const a of signed) {
    const list = byMessage.get(a.message_id) ?? [];
    list.push(a);
    byMessage.set(a.message_id, list);
  }
  return rows.map((m) => ({ ...m, attachments: byMessage.get(m.id) ?? [] }));
}
