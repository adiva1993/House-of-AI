"use client";

import { motion } from "motion/react";
import {
  Download,
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  Trash2,
} from "lucide-react";
import { clockTime, fileExtension, formatBytes, type ChatAttachment, type ChatMessage } from "@/lib/chat";

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

/** Message text with links made clickable. */
function RichText({ text, mine }: { text: string; mine: boolean }) {
  const parts = text.split(URL_RE);
  return (
    <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`underline underline-offset-2 ${mine ? "text-white" : "text-sky"}`}
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

function FileTypeIcon({ name, mime }: { name: string; mime: string }) {
  const ext = fileExtension(name).toLowerCase();
  const cls = "h-6 w-6";
  if (["zip", "rar", "7z", "tar", "gz", "bz2", "xz"].includes(ext)) return <FileArchive className={cls} aria-hidden />;
  if (["xls", "xlsx", "csv", "ods", "numbe"].includes(ext)) return <FileSpreadsheet className={cls} aria-hidden />;
  if (["ppt", "pptx", "key", "odp"].includes(ext)) return <Presentation className={cls} aria-hidden />;
  if (["js", "ts", "tsx", "py", "java", "c", "cpp", "html", "css", "json", "xml", "sh"].includes(ext)) {
    return <FileCode className={cls} aria-hidden />;
  }
  if (mime.startsWith("video/")) return <FileVideo className={cls} aria-hidden />;
  if (mime.startsWith("audio/")) return <FileAudio className={cls} aria-hidden />;
  if (["pdf", "doc", "docx", "txt", "rtf", "odt", "md", "pages"].includes(ext) || mime.startsWith("text/")) {
    return <FileText className={cls} aria-hidden />;
  }
  return <File className={cls} aria-hidden />;
}

function FileCard({ a, mine }: { a: ChatAttachment; mine: boolean }) {
  return (
    <a
      href={a.downloadUrl ?? undefined}
      download={a.name}
      className={`flex w-64 max-w-full items-center gap-3 rounded-2xl p-3 transition-colors ${
        mine ? "bg-white/15 hover:bg-white/25" : "bg-white/[0.06] hover:bg-white/10"
      }`}
      title={`Download ${a.name}`}
    >
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${mine ? "bg-white/20" : "bg-brand/25"}`}>
        <FileTypeIcon name={a.name} mime={a.mime_type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{a.name}</span>
        <span className={`block text-xs ${mine ? "text-white/75" : "text-muted"}`}>
          {formatBytes(a.size_bytes)}
          {fileExtension(a.name) && ` · ${fileExtension(a.name)}`}
        </span>
      </span>
      <Download className="h-5 w-5 shrink-0 opacity-80" aria-hidden />
    </a>
  );
}

function Attachments({
  items,
  mine,
  onOpenImage,
}: {
  items: ChatAttachment[];
  mine: boolean;
  onOpenImage: (a: ChatAttachment) => void;
}) {
  const images = items.filter((a) => a.kind === "image");
  const others = items.filter((a) => a.kind !== "image");
  return (
    <div className={`flex flex-col gap-1.5 ${mine ? "items-end" : "items-start"}`}>
      {images.length > 0 && (
        <div className={`grid gap-1 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"} max-w-[20rem]`}>
          {images.map((a) => (
            <button
              key={a.id}
              onClick={() => onOpenImage(a)}
              className={`overflow-hidden rounded-2xl bg-white/5 ${images.length === 1 ? "" : "aspect-square"}`}
              aria-label={`Open photo ${a.name}`}
            >
              {a.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={a.url}
                  alt={a.name}
                  loading="lazy"
                  width={a.width ?? undefined}
                  height={a.height ?? undefined}
                  className={`h-full w-full object-cover ${images.length === 1 ? "max-h-80" : ""}`}
                />
              ) : (
                <span className="shimmer block h-40 w-40" />
              )}
            </button>
          ))}
        </div>
      )}
      {others.map((a) =>
        a.kind === "video" && a.url ? (
          <div key={a.id} className="max-w-[20rem] overflow-hidden rounded-2xl bg-black">
            <video src={a.url} controls playsInline preload="metadata" className="max-h-96 w-full" />
          </div>
        ) : a.kind === "audio" && a.url ? (
          <div key={a.id} className={`rounded-2xl p-2 ${mine ? "bg-white/15" : "bg-white/[0.06]"}`}>
            <audio src={a.url} controls preload="metadata" className="h-10 w-64 max-w-full" />
            <p className={`px-2 pt-1 text-xs ${mine ? "text-white/75" : "text-muted"}`}>
              {a.name.startsWith("voice-message") ? "Voice message" : a.name}
            </p>
          </div>
        ) : (
          <FileCard key={a.id} a={a} mine={mine} />
        ),
      )}
    </div>
  );
}

export function MessageBubble({
  message,
  mine,
  firstInGroup,
  lastInGroup,
  seen,
  onUnsend,
  onOpenImage,
}: {
  message: ChatMessage;
  mine: boolean;
  firstInGroup: boolean;
  lastInGroup: boolean;
  seen: boolean;
  onUnsend: (id: string) => void;
  onOpenImage: (a: ChatAttachment) => void;
}) {
  const onlyMedia = !message.body && message.attachments.length > 0;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 500, damping: 36 }}
      className={`group flex ${mine ? "justify-end" : "justify-start"} ${firstInGroup ? "mt-3" : "mt-0.5"}`}
    >
      <div className={`flex max-w-[85%] items-center gap-1.5 sm:max-w-[70%] ${mine ? "flex-row-reverse" : ""}`}>
        <div className={`flex min-w-0 flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
          {message.attachments.length > 0 && (
            <Attachments items={message.attachments} mine={mine} onOpenImage={onOpenImage} />
          )}
          {message.body && (
            <div
              className={`rounded-3xl px-4 py-2 ${
                mine
                  ? `bg-brand-gradient text-white ${lastInGroup ? "rounded-br-lg" : ""}`
                  : `border border-line bg-white/[0.07] ${lastInGroup ? "rounded-bl-lg" : ""}`
              }`}
            >
              <RichText text={message.body} mine={mine} />
            </div>
          )}
          {(lastInGroup || onlyMedia) && (
            <span className="px-2 text-[11px] text-muted">
              {clockTime(message.created_at)}
              {mine && seen && " · Seen"}
            </span>
          )}
        </div>
        {mine && (
          <button
            onClick={() => onUnsend(message.id)}
            className="rounded-full p-1.5 text-muted opacity-0 transition-opacity hover:bg-white/10 hover:text-coral focus:opacity-100 group-hover:opacity-100"
            aria-label="Unsend message"
            title="Unsend"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </motion.li>
  );
}
