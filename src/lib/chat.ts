// Messenger helpers shared by server and browser code.
import type { ProfileCard } from "@/lib/types";

export const CHAT_BUCKET = "chat";
/** Per-file limit. Matches the storage bucket and Supabase's free-plan cap. */
export const MAX_CHAT_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_CHAT_FILES = 10;
export const MAX_MESSAGE_LENGTH = 4000;
export const MESSAGE_PAGE_SIZE = 40;
/** How long a private file link stays valid. */
export const SIGNED_URL_SECONDS = 6 * 60 * 60;

export type AttachmentKind = "image" | "video" | "audio" | "file";

export type ChatAttachment = {
  id: string;
  message_id: string;
  kind: AttachmentKind;
  path: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  position: number;
  /** Short-lived link to view or play the file. */
  url: string | null;
  /** Short-lived link that downloads the file with its original name. */
  downloadUrl: string | null;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  attachments: ChatAttachment[];
};

export type InboxItem = {
  conversationId: string;
  peer: ProfileCard;
  lastMessageAt: string;
  preview: string;
  lastFromMe: boolean;
  unread: number;
};

export type AttachmentInput = {
  path: string;
  kind: AttachmentKind;
  name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
};

// Browsers play these inline; anything else is offered as a download.
const INLINE_IMAGE = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
const INLINE_VIDEO = /^video\/(mp4|webm|ogg|quicktime)$/;
const INLINE_AUDIO = /^audio\//;

export function kindForMime(mime: string): AttachmentKind {
  const m = mime.toLowerCase();
  if (INLINE_IMAGE.test(m)) return "image";
  if (INLINE_VIDEO.test(m)) return "video";
  if (INLINE_AUDIO.test(m)) return "audio";
  return "file";
}

/** A storage-safe version of a file name (keeps the extension). */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+/, "")
    .slice(-120);
  return cleaned || "file";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`;
}

export function attachmentLabel(kind: string | null, count: number): string {
  if (!kind || count === 0) return "";
  const many = count > 1;
  switch (kind) {
    case "image":
      return many ? `📷 ${count} photos` : "📷 Photo";
    case "video":
      return many ? `🎬 ${count} videos` : "🎬 Video";
    case "audio":
      return "🎤 Voice or audio";
    default:
      return many ? `📎 ${count} files` : "📎 File";
  }
}

export function fileExtension(name: string): string {
  const ext = name.includes(".") ? name.split(".").pop() ?? "" : "";
  return ext.slice(0, 5).toUpperCase();
}

/** Short time for a chat bubble, such as "14:05". */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** Day heading between messages: Today, Yesterday or a date. */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: d.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}
