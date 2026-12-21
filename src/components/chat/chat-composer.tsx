"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { File as FileIcon, ImagePlus, Loader2, Mic, Paperclip, SendHorizontal, Square, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sendMessage } from "@/app/actions/messages";
import { readDimensions, uploadWithProgress } from "@/components/chat/upload";
import {
  CHAT_BUCKET,
  MAX_CHAT_FILE_BYTES,
  MAX_CHAT_FILES,
  MAX_MESSAGE_LENGTH,
  formatBytes,
  kindForMime,
  safeFileName,
  type AttachmentInput,
  type AttachmentKind,
} from "@/lib/chat";

type Pending = {
  key: string;
  name: string;
  size: number;
  mime: string;
  kind: AttachmentKind;
  preview: string | null;
  progress: number;
  status: "uploading" | "done" | "error";
  path: string;
  width: number | null;
  height: number | null;
  abort: AbortController;
};

export type ComposerHandle = { addFiles: (files: File[]) => void };

function pickRecorderType(): string {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

export const ChatComposer = forwardRef<
  ComposerHandle,
  { conversationId: string; userId: string; onSent: (id: string) => void; onTyping: () => void }
>(function ChatComposer({ conversationId, userId, onSent, onTyping }, ref) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [recording, setRecording] = useState<{ started: number; seconds: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const anyInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);

  const uploading = files.some((f) => f.status === "uploading");
  const ready = files.filter((f) => f.status === "done");
  const canSend = !pending && !uploading && (body.trim().length > 0 || ready.length > 0);

  // Grow the text box with its content, up to a limit.
  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [body]);

  // Tick the recording timer.
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(
      () => setRecording((r) => (r ? { ...r, seconds: Math.floor((Date.now() - r.started) / 1000) } : r)),
      500,
    );
    return () => clearInterval(t);
  }, [recording]);

  // Stop the microphone if the chat closes mid-recording.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  async function addOne(file: File | Blob, name: string) {
    if (file.size > MAX_CHAT_FILE_BYTES) {
      setError(`${name} is too large. Each file can be up to ${formatBytes(MAX_CHAT_FILE_BYTES)}.`);
      return;
    }
    const mime = file.type || "application/octet-stream";
    const kind = kindForMime(mime);
    const key = crypto.randomUUID();
    const path = `${conversationId}/${userId}/${key}/${safeFileName(name)}`;
    const preview = kind === "image" || kind === "video" ? URL.createObjectURL(file) : null;
    const abort = new AbortController();
    const item: Pending = {
      key, name, size: file.size, mime, kind, preview, progress: 0,
      status: "uploading", path, width: null, height: null, abort,
    };
    setFiles((f) => [...f, item]);

    const dims = kind === "image" || kind === "video" ? await readDimensions(file, kind) : { width: null, height: null };
    try {
      await uploadWithProgress(path, file, mime, (p) =>
        setFiles((f) => f.map((x) => (x.key === key ? { ...x, progress: p } : x))),
      abort.signal);
      setFiles((f) => f.map((x) => (x.key === key ? { ...x, status: "done", ...dims } : x)));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setFiles((f) => f.map((x) => (x.key === key ? { ...x, status: "error" } : x)));
      setError(`Couldn't upload ${name}. ${(e as Error).message}`);
    }
  }

  function addFiles(list: File[]) {
    setError(null);
    const room = MAX_CHAT_FILES - files.length;
    if (list.length > room) setError(`You can send up to ${MAX_CHAT_FILES} files at a time.`);
    for (const file of list.slice(0, Math.max(0, room))) void addOne(file, file.name || "file");
  }

  useImperativeHandle(ref, () => ({ addFiles }));

  function remove(key: string) {
    const target = files.find((f) => f.key === key);
    if (!target) return;
    target.abort.abort();
    if (target.preview) URL.revokeObjectURL(target.preview);
    setFiles((f) => f.filter((x) => x.key !== key));
    if (target.status === "done") void createClient().storage.from(CHAT_BUCKET).remove([target.path]);
  }

  function send() {
    if (!canSend) return;
    setError(null);
    const attachments: AttachmentInput[] = ready.map((f) => ({
      path: f.path,
      kind: f.kind,
      name: f.name.slice(0, 255),
      mime_type: f.mime,
      size_bytes: f.size,
      width: f.width,
      height: f.height,
    }));
    const text = body;
    start(async () => {
      const result = await sendMessage({ conversationId, body: text, attachments });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      ready.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
      const sent = new Set(ready.map((f) => f.key));
      setFiles((f) => f.filter((x) => !sent.has(x.key)));
      setBody("");
      if (result.id) onSent(result.id);
      textarea.current?.focus();
    });
  }

  async function toggleRecording() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickRecorderType();
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(null);
        const mime = (rec.mimeType || type || "audio/webm").split(";")[0];
        const blob = new Blob(chunks, { type: mime });
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
        const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
        if (blob.size > 0) void addOne(blob, `voice-message-${stamp}.${ext}`);
      };
      recorder.current = rec;
      rec.start();
      setRecording({ started: Date.now(), seconds: 0 });
    } catch {
      setError("Couldn't use the microphone. Check that SocialBird is allowed to use it.");
    }
  }

  return (
    <div className="border-t border-line p-3">
      <AnimatePresence>
        {files.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-2 flex gap-2 overflow-x-auto pb-1"
            aria-label="Files to send"
          >
            {files.map((f) => (
              <motion.li
                key={f.key}
                layout
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-white/5"
              >
                {f.kind === "image" && f.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.preview} alt="" className="h-full w-full object-cover" />
                ) : f.kind === "video" && f.preview ? (
                  <video src={f.preview} className="h-full w-full object-cover" muted playsInline />
                ) : (
                  <span className="flex h-full flex-col items-center justify-center gap-1 p-1.5 text-center">
                    {f.kind === "audio" ? <Mic className="h-5 w-5 text-sky" /> : <FileIcon className="h-5 w-5 text-sky" />}
                    <span className="line-clamp-2 break-all text-[10px] leading-tight text-muted">{f.name}</span>
                  </span>
                )}
                {f.status === "uploading" && (
                  <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/40">
                    <span className="bg-brand-gradient block h-full transition-[width]" style={{ width: `${Math.round(f.progress * 100)}%` }} />
                  </span>
                )}
                {f.status === "error" && (
                  <span className="absolute inset-0 flex items-center justify-center bg-coral/50 text-xs font-semibold">Failed</span>
                )}
                <button
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 hover:bg-black/80"
                  onClick={() => remove(f.key)}
                  aria-label={`Remove ${f.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      {error && (
        <p className="mb-2 rounded-xl bg-coral/15 px-3 py-2 text-sm text-coral" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-end gap-1.5">
        <input
          ref={anyInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <input
          ref={mediaInput}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <IconButton label="Attach a file or document" onClick={() => anyInput.current?.click()} disabled={!!recording}>
          <Paperclip className="h-5 w-5" />
        </IconButton>
        <IconButton label="Send photos or videos" onClick={() => mediaInput.current?.click()} disabled={!!recording}>
          <ImagePlus className="h-5 w-5 text-[#3ccf9e]" />
        </IconButton>

        {recording ? (
          <div className="flex min-h-11 flex-1 items-center gap-3 rounded-3xl border border-coral/40 bg-coral/10 px-4">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-coral" aria-hidden />
            <span className="text-sm">
              Recording {Math.floor(recording.seconds / 60)}:{String(recording.seconds % 60).padStart(2, "0")}
            </span>
            <span className="ml-auto text-xs text-muted">Press stop to add it</span>
          </div>
        ) : (
          <textarea
            ref={textarea}
            rows={1}
            value={body}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Message"
            aria-label="Message"
            className="field min-h-11 min-w-0 flex-1 resize-none rounded-3xl! py-2.5! text-[15px]"
            onChange={(e) => {
              setBody(e.target.value);
              if (Date.now() - lastTyping.current > 2000) {
                lastTyping.current = Date.now();
                onTyping();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.files);
              if (pasted.length) {
                e.preventDefault();
                addFiles(pasted);
              }
            }}
          />
        )}

        <IconButton label={recording ? "Stop recording" : "Record a voice message"} onClick={toggleRecording}>
          {recording ? <Square className="h-5 w-5 fill-coral text-coral" /> : <Mic className="h-5 w-5 text-gold" />}
        </IconButton>
        <button
          className="btn btn-primary h-11 w-11 shrink-0 p-0"
          onClick={send}
          disabled={!canSend}
          aria-label="Send"
          title={uploading ? "Waiting for files to finish uploading" : "Send"}
        >
          {pending || uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <SendHorizontal className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
});

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}
