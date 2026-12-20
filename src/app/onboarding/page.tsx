import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserId } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { FadeIn } from "@/components/fade-in";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function OnboardingPage() {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name, country")
    .eq("id", userId)
    .single();
  if (profile?.username) redirect("/home");

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="mb-8">
        <Logo size="lg" href="/onboarding" />
      </div>
      <FadeIn className="glass w-full max-w-md rounded-[1.75rem] p-7 sm:p-8">
        <h1 className="text-2xl font-bold">Pick your username</h1>
        <p className="mb-6 mt-1 text-muted">This is how friends will find you on SocialBird.</p>
        <OnboardingForm displayName={profile?.display_name ?? ""} />
      </FadeIn>
    </main>
  );
}
