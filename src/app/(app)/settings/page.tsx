import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/profile-form";
import { BlockedList } from "@/components/blocked-list";
import type { ProfileCard } from "@/lib/types";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireProfile();
  const supabase = await createClient();
  const { data: blocks } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", me.id);
  const ids = (blocks ?? []).map((b) => b.blocked_id);
  // Row-level security hides blocked people's profiles from you, so the list
  // shows placeholders rather than names.
  const blocked: ProfileCard[] = ids.map((id) => ({ id, username: null, display_name: "Blocked user", avatar_url: null }));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <ProfileForm profile={me} />
      <BlockedList people={blocked} />
    </div>
  );
}
