"use client";

import { useActionState, useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { updateProfile } from "@/app/actions/profile";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/form-message";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/client";
import { COUNTRY_OPTIONS } from "@/lib/countries";
import { RELATIONSHIP_OPTIONS, MAX_IMAGE_BYTES } from "@/lib/constants";
import { mediaUrl } from "@/lib/media";
import type { Profile } from "@/lib/types";

const PRIVACY = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "only_me", label: "Only me" },
];

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfile, undefined);
  const privacy = (profile.field_privacy ?? {}) as Record<string, string>;
  const [avatarPath, setAvatarPath] = useState("");
  const [coverPath, setCoverPath] = useState("");
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined, which: "avatar" | "cover") {
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) return setUploadError("Images must be 10 MB or smaller.");
    setUploadError(null);
    setUploading(which);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `${profile.id}/${which}-${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("media").upload(path, file, { contentType: file.type });
    setUploading(null);
    if (error) return setUploadError("Upload failed. Please try again.");
    if (which === "avatar") setAvatarPath(path);
    else setCoverPath(path);
  }

  const avatarPreview = { ...profile, avatar_url: avatarPath || profile.avatar_url };
  const cover = mediaUrl(coverPath || profile.cover_url);

  return (
    <form action={action} className="glass space-y-5 rounded-card p-5">
      <input type="hidden" name="avatarPath" value={avatarPath} />
      <input type="hidden" name="coverPath" value={coverPath} />
      <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0], "avatar")} />
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0], "cover")} />

      <div>
        <button
          type="button"
          onClick={() => coverInput.current?.click()}
          className="group relative block h-32 w-full overflow-hidden rounded-2xl"
          aria-label="Change cover photo"
        >
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="bg-brand-gradient h-full w-full opacity-80" />
          )}
          <span className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 text-sm font-semibold opacity-0 transition-opacity group-hover:opacity-100">
            {uploading === "cover" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />} Change cover
          </span>
        </button>
        <button
          type="button"
          onClick={() => avatarInput.current?.click()}
          className="group relative -mt-10 ml-4 block rounded-full"
          aria-label="Change profile photo"
        >
          <Avatar profile={avatarPreview} size={88} ring />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
            {uploading === "avatar" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
          </span>
        </button>
        {uploadError && <p className="mt-2 text-sm text-coral">{uploadError}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name">
          <input className="field" name="displayName" defaultValue={profile.display_name} maxLength={60} required />
        </Field>
        <Field label="Username">
          <input className="field opacity-60" value={`@${profile.username}`} disabled readOnly />
        </Field>
      </div>
      <Field label="Bio" hint="A short line under your name. Up to 160 characters.">
        <input className="field" name="bio" defaultValue={profile.bio} maxLength={160} />
      </Field>
      <Field label="About me">
        <textarea className="field" name="about" rows={4} defaultValue={profile.about} maxLength={2000} />
      </Field>
      <Field label="Interests" hint="Separate with commas, for example: music, cricket, travel">
        <input className="field" name="interests" defaultValue={profile.interests.join(", ")} maxLength={400} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City">
          <input className="field" name="city" defaultValue={profile.city} maxLength={80} />
        </Field>
        <Field label="Country">
          <select className="field" name="country" defaultValue={profile.country ?? ""}>
            <option value="">Not set</option>
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Relationship status">
          <select className="field" name="relationshipStatus" defaultValue={profile.relationship_status ?? ""}>
            <option value="">Not set</option>
            {RELATIONSHIP_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Birthday">
          <input className="field" type="date" name="birthday" defaultValue={profile.birthday ?? ""} />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-2xl border border-line p-4">
        <legend className="px-1 font-semibold">Privacy</legend>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="block">Private profile</span>
            <span className="block text-xs text-muted">Only friends see your posts, scraps and friends list.</span>
          </span>
          <input type="checkbox" name="isPrivate" defaultChecked={profile.is_private} className="h-5 w-5 accent-[var(--sb-blue)]" />
        </label>
        <PrivacySelect label="Who can leave scraps" name="whoCanScrap" value={profile.who_can_scrap}
          options={[{ value: "everyone", label: "Everyone" }, { value: "friends", label: "Friends" }, { value: "nobody", label: "Nobody" }]} />
        <PrivacySelect label="Who can message you" name="whoCanMessage" value={profile.who_can_message}
          options={[{ value: "everyone", label: "Everyone" }, { value: "friends", label: "Friends" }, { value: "nobody", label: "Nobody" }]} />
        <PrivacySelect label="Who sees your birthday" name="birthdayPrivacy" value={privacy.birthday ?? "friends"} options={PRIVACY} />
        <PrivacySelect label="Who sees your city" name="cityPrivacy" value={privacy.city ?? "everyone"} options={PRIVACY} />
        <PrivacySelect label="Who sees your relationship status" name="relationshipPrivacy" value={privacy.relationship_status ?? "friends"} options={PRIVACY} />
      </fieldset>

      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary">Save changes</SubmitButton>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function PrivacySelect({
  label,
  name,
  value,
  options,
}: {
  label: string;
  name: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <select className="field w-36 py-1.5" name={name} defaultValue={value}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
