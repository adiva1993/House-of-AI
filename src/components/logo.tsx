import Link from "next/link";

export function Logo({ href = "/", size = "md" }: { href?: string; size?: "sm" | "md" | "lg" }) {
  const dims = { sm: 28, md: 36, lg: 56 }[size];
  const text = { sm: "text-lg", md: "text-2xl", lg: "text-4xl" }[size];
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="SocialBird home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/bird.png"
        alt=""
        width={dims}
        height={dims}
        className="transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg]"
      />
      <span className={`${text} font-bold tracking-tight`}>
        Social<span className="text-gradient">Bird</span>
      </span>
    </Link>
  );
}
