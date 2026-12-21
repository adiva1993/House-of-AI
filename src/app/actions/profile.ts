"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkText } from "@/lib/moderation";
import type { FormState } from "@/app/actions/auth";
import type { Database } from "@/lib/database.types";

const privacyLevel = z.enum(["everyone", "friends", "only_me"]);

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Your name can't be empty.").max(60),
  bio: z.string().trim().max(160, "Keep your bio under 160 characters."),
  about: z.string().trim().max(2000),
  interests: z.string().max(400),
  city: z.string().trim().max(80),
  country: z.string().regex(/^[A-Z]{2}$/).or(z.literal("")),
  relationshipStatus: z
    .enum(["single", "in_a_relationship", "engaged", "married", "its_complicated"])
    .or(z.literal("")),
  birthday: z.iso.date().or(z.literal("")),
  avatarPath: z.string().max(300).or(z.literal("")),
  coverPath: z.string().max(300).or(z.literal("")),
  isPrivate: z.boolean(),
  whoCanScrap: z.enum(["everyone", "friends", "nobody"]),
  whoCanMessage: z.enum(["everyone", "friends", "nobody"]),
  birthdayPrivacy: privacyLevel,
  cityPrivacy: privacyLevel,
  relationshipPrivacy: privacyLevel,
});

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    bio: formData.get("bio") ?? "",
    about: formData.get("about") ?? "",
    interests: formData.get("interests") ?? "",
    city: formData.get("city") ?? "",
    country: formData.get("country") ?? "",
    relationshipStatus: formData.get("relationshipStatus") ?? "",
    birthday: formData.get("birthday") ?? "",
    avatarPath: formData.get("avatarPath") ?? "",
    coverPath: formData.get("coverPath") ?? "",
    isPrivate: formData.get("isPrivate") === "on",
    whoCanScrap: formData.get("whoCanScrap") ?? "friends",
    whoCanMessage: formData.get("whoCanMessage") ?? "everyone",
    birthdayPrivacy: formData.get("birthdayPrivacy") ?? "friends",
    cityPrivacy: formData.get("cityPrivacy") ?? "everyone",
    relationshipPrivacy: formData.get("relationshipPrivacy") ?? "friends",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;

  for (const text of [p.displayName, p.bio, p.about]) {
    const result = checkText(text);
    if (!result.ok) return { error: result.reason };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return { error: "Please sign in again." };

  for (const path of [p.avatarPath, p.coverPath]) {
    if (path && !path.startsWith(`${userId}/`)) return { error: "That image doesn't belong to you." };
  }

  const interests = p.interests
    .split(",")
    .map((i) => i.trim())
    .filter(Boolean)
    .slice(0, 20);

  const update: Database["public"]["Tables"]["profiles"]["Update"] = {
    display_name: p.displayName,
    bio: p.bio,
    about: p.about,
    interests,
    city: p.city,
    country: p.country || null,
    relationship_status: p.relationshipStatus || null,
    birthday: p.birthday || null,
    is_private: p.isPrivate,
    who_can_scrap: p.whoCanScrap,
    who_can_message: p.whoCanMessage,
    field_privacy: {
      birthday: p.birthdayPrivacy,
      city: p.cityPrivacy,
      relationship_status: p.relationshipPrivacy,
    },
  };
  if (p.avatarPath) update.avatar_url = p.avatarPath;
  if (p.coverPath) update.cover_url = p.coverPath;

  const { error } = await supabase.from("profiles").update(update).eq("id", userId);
  if (error) return { error: "Couldn't save your profile. Please try again." };
  revalidatePath("/", "layout");
  return { message: "Profile saved." };
}
