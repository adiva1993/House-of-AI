import Link from "next/link";
import { Camera, Heart, MessageCircle, Sparkles, Star, Users } from "lucide-react";
import { Logo } from "@/components/logo";
import { FadeIn } from "@/components/fade-in";

const FEATURES = [
  { icon: Camera, title: "Stories, photos and videos", text: "Share moments with the people who matter, the way you like." },
  { icon: MessageCircle, title: "Scrapbook and testimonials", text: "Leave friends a scrap on their wall, just like the good old days." },
  { icon: Heart, title: "Feelings and reactions", text: "Say how you feel and react with more than a like." },
  { icon: Star, title: "Stars that mean something", text: "Give a star to people who help, inspire or make you laugh." },
  { icon: Users, title: "Communities and polls", text: "Find your people, ask questions and see what the world thinks." },
  { icon: Sparkles, title: "World news, your country", text: "Catch up on what's happening anywhere, then talk about it." },
];

export default function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5">
      <header className="flex items-center justify-between py-6">
        <Logo size="md" />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn btn-ghost">Sign in</Link>
          <Link href="/signup" className="btn btn-primary">Join SocialBird</Link>
        </nav>
      </header>

      <section className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-2">
        <FadeIn>
          <p className="mb-4 text-xs font-semibold tracking-[0.35em] text-muted">
            SHARE <span className="text-sky">•</span> CONNECT <span className="text-violet">•</span> DISCOVER
          </p>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Your friends, your feelings, <span className="text-gradient">your world.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg text-muted">
            SocialBird brings back the warmth of a real friends network, with a modern look, live
            world news and helpful AI built in.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="btn btn-primary px-6 py-3 text-base">Create your account</Link>
            <Link href="/login" className="btn btn-ghost px-6 py-3 text-base">I already have one</Link>
          </div>
        </FadeIn>

        <FadeIn delay={0.15} className="relative">
          <div className="glass overflow-hidden rounded-[2rem] p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/socialbird-logo.png" alt="SocialBird: Share, Connect, Discover" className="w-full rounded-[1.6rem]" />
          </div>
        </FadeIn>
      </section>

      <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <FadeIn key={f.title} delay={0.05 * i} className="glass rounded-card p-5">
            <span className="bg-brand-gradient mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl">
              <f.icon className="h-5 w-5 text-white" aria-hidden />
            </span>
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-muted">{f.text}</p>
          </FadeIn>
        ))}
      </section>
    </main>
  );
}
