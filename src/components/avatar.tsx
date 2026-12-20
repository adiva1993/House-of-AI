import { mediaUrl } from "@/lib/media";

type Props = {
  profile: { display_name: string; username: string | null; avatar_url: string | null };
  size?: number;
  ring?: boolean;
  className?: string;
};

const PALETTE = ["#5b8cff", "#8b6dff", "#6ec3ff", "#ff6b81", "#3ccf9e", "#ffc861"];

export function Avatar({ profile, size = 40, ring = false, className = "" }: Props) {
  const name = profile.display_name || profile.username || "?";
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const color = PALETTE[(name.charCodeAt(0) + name.length) % PALETTE.length];
  const url = mediaUrl(profile.avatar_url);

  const inner = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className="h-full w-full rounded-full object-cover" />
  ) : (
    <span
      className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white"
      style={{ background: `linear-gradient(135deg, ${color}, #1b2350)`, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );

  return (
    <span
      className={`inline-block shrink-0 rounded-full ${ring ? "ring-story p-[2.5px]" : ""} ${className}`}
      style={{ width: size, height: size }}
    >
      <span className={`block h-full w-full rounded-full ${ring ? "bg-bg p-[2px]" : ""}`}>{inner}</span>
    </span>
  );
}
