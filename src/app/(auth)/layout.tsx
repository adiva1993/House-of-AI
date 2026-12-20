import { Logo } from "@/components/logo";
import { FadeIn } from "@/components/fade-in";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="mb-8">
        <Logo size="lg" />
      </div>
      <FadeIn className="glass w-full max-w-md rounded-[1.75rem] p-7 sm:p-8">{children}</FadeIn>
    </main>
  );
}
