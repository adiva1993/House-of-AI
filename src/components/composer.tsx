"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ImagePlus, Loader2, MapPin, Smile, Video, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/client";
import { createPost } from "@/app/actions/posts";
import { FEELINGS, MAX_IMAGE_BYTES, MAX_PHOTOS, MAX_VIDEO_BYTES, VISIBILITY_OPTIONS } from "@/lib/constants";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

type Upload = {
  key: string;
  kind: "image" | "video";
  preview: string;
  status: "uploading" | "done" | "error";
  path?: string;
  width?: number;
  height?: number;
};

function readDimensions(file: File, kind: "image" | "video"): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    if (kind === "image") {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({});
      img.src = url;
    } else {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolve({ width: v.videoWidth || undefined, height: v.videoHeight || undefined });
      v.onerror = () => resolve({});
      v.src = url;
    }
  });
}

export function Composer({ me }: { me: ProfileCard }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [feeling, setFeeling] = useState<{ label: string; emoji: string } | null>(null);
  const [feelingOpen, setFeelingOpen] = useState(false);
  const [location, setLocation] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"public" | "friends" | "only_me">("friends");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [pending, start] = useTransition();
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const hasVideo = uploads.some((u) => u.kind === "video");
  const hasPhotos = uploads.some((u) => u.kind === "image");
  const uploading = uploads.some((u) => u.status === "uploading");
  const expanded = focused || body.length > 0 || uploads.length > 0 || feeling || location !== null;
  const canPost = !pending && !uploading && (body.trim() || uploads.length || feeling);

  async function addFiles(files: FileList | null, kind: "image" | "video") {
    if (!files?.length) return;
    setError(null);
    const supabase = createClient();
    const list = Array.from(files).slice(0, kind === "video" ? 1 : MAX_PHOTOS - uploads.length);

    for (const file of list) {
      const limit = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size > limit) {
        setError(`${file.name} is too large. The limit is ${limit / 1024 / 1024} MB.`);
        continue;
      }
      const key = crypto.randomUUID();
      const ext = (file.name.split(".").pop() || (kind === "video" ? "mp4" : "jpg")).toLowerCase();
      const path = `${me.id}/${key}.${ext}`;
      const preview = URL.createObjectURL(file);
      setUploads((u) => [...u, { key, kind, preview, status: "uploading" }]);

      const dims = await readDimensions(file, kind);
      const { error: uploadError } = await supabase.storage
        .from("media")
        .upload(path, file, { contentType: file.type, upsert: false });
      setUploads((u) =>
        u.map((x) =>
          x.key === key
            ? uploadError
              ? { ...x, status: "error" }
              : { ...x, status: "done", path, ...dims }
            : x,
        ),
      );
      if (uploadError) setError(`Couldn't upload ${file.name}. Please try again.`);
    }
  }

  function removeUpload(key: string) {
    const target = uploads.find((u) => u.key === key);
    setUploads((u) => u.filter((x) => x.key !== key));
    if (target?.path) void createClient().storage.from("media").remove([target.path]);
  }

  function submit() {
    setError(null);
    start(async () => {
      const result = await createPost({
        body,
        feeling: feeling?.label ?? null,
        feelingEmoji: feeling?.emoji ?? null,
        location: location?.trim() || null,
        visibility,
        media: uploads
          .filter((u) => u.status === "done" && u.path)
          .map((u) => ({ path: u.path!, kind: u.kind, width: u.width ?? null, height: u.height ?? null })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBody("");
      setFeeling(null);
      setLocation(null);
      setUploads([]);
      setFocused(false);
      router.refresh();
    });
  }

  return (
    <motion.section layout className="glass rounded-card p-4">
      <div className="flex gap-3">
        <Avatar profile={me} size={44} />
        <div className="min-w-0 flex-1">
          {feeling && (
            <p className="mb-1 text-sm text-muted">
              {displayName(me)} is feeling {feeling.emoji} <span className="text-ink">{feeling.label}</span>
              <button className="ml-2 text-xs text-sky hover:underline" onClick={() => setFeeling(null)}>remove</button>
            </p>
          )}
          <textarea
            className="w-full resize-none bg-transparent pt-2 text-[16px] outline-none placeholder:text-muted"
            rows={expanded ? 3 : 1}
            placeholder={`What's on your mind, ${displayName(me).split(" ")[0]}?`}
            value={body}
            maxLength={5000}
            onFocus={() => setFocused(true)}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Write a post"
          />
        </div>
      </div>

      <AnimatePresence>
        {uploads.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4"
          >
            {uploads.map((u) => (
              <motion.div
                key={u.key}
                layout
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`relative overflow-hidden rounded-xl bg-white/5 ${u.kind === "video" ? "col-span-3 sm:col-span-4" : "aspect-square"}`}
              >
                {u.kind === "video" ? (
                  <video src={u.preview} className="max-h-64 w-full" muted playsInline controls />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.preview} alt="" className="h-full w-full object-cover" />
                )}
                {u.status === "uploading" && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <Loader2 className="h-6 w-6 animate-spin" aria-label="Uploading" />
                  </span>
                )}
                {u.status === "error" && (
                  <span className="absolute inset-0 flex items-center justify-center bg-coral/40 text-xs font-semibold">
                    Failed
                  </span>
                )}
                <button
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 hover:bg-black/80"
                  onClick={() => removeUpload(u.key)}
                  aria-label="Remove"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {location !== null && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-sky" aria-hidden />
            <input
              className="field py-2"
              placeholder="Where are you?"
              value={location}
              maxLength={120}
              autoFocus
              onChange={(e) => setLocation(e.target.value)}
              aria-label="Location"
            />
            <button className="rounded-full p-1.5 hover:bg-white/10" onClick={() => setLocation(null)} aria-label="Remove location">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {feelingOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-white/[0.03] p-2 sm:grid-cols-4"
          >
            {FEELINGS.map((f) => (
              <button
                key={f.label}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/10 ${feeling?.label === f.label ? "bg-white/10" : ""}`}
                onClick={() => {
                  setFeeling(f);
                  setFeelingOpen(false);
                }}
              >
                <span className="text-lg">{f.emoji}</span> {f.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {error && <p className="mt-3 rounded-xl bg-coral/15 px-3 py-2 text-sm text-coral" role="alert">{error}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-line pt-3">
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { void addFiles(e.target.files, "image"); e.target.value = ""; }} />
        <input ref={videoInput} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={(e) => { void addFiles(e.target.files, "video"); e.target.value = ""; }} />
        <ToolButton onClick={() => photoInput.current?.click()} disabled={hasVideo || uploads.length >= MAX_PHOTOS} icon={<ImagePlus className="h-5 w-5 text-[#3ccf9e]" />} label="Photo" />
        <ToolButton onClick={() => videoInput.current?.click()} disabled={hasPhotos || hasVideo} icon={<Video className="h-5 w-5 text-coral" />} label="Video" />
        <ToolButton onClick={() => setFeelingOpen((o) => !o)} icon={<Smile className="h-5 w-5 text-gold" />} label="Feeling" />
        <ToolButton onClick={() => setLocation((l) => (l === null ? "" : l))} icon={<MapPin className="h-5 w-5 text-sky" />} label="Place" />
        <div className="ml-auto flex items-center gap-2">
          <select
            className="field w-auto py-1.5 text-sm"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
            aria-label="Who can see this post"
          >
            {VISIBILITY_OPTIONS.map((v) => (
              <option key={v.value} value={v.value}>{v.label}</option>
            ))}
          </select>
          <button className="btn btn-primary" onClick={submit} disabled={!canPost}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Post
          </button>
        </div>
      </div>
    </motion.section>
  );
}

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-white/5 hover:text-ink disabled:opacity-40"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
