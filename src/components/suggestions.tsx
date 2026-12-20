import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { FriendButton } from "@/components/friend-button";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

export function Suggestions({ people }: { people: ProfileCard[] }) {
  if (people.length === 0) return null;
  return (
    <section className="glass rounded-card p-4">
      <h2 className="mb-3 font-semibold">People you may know</h2>
      <ul className="space-y-3">
        {people.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar profile={p} size={40} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{displayName(p)}</span>
                <span className="block truncate text-xs text-muted">@{p.username}</span>
              </span>
            </Link>
            <FriendButton otherId={p.id} initial="none" compact />
          </li>
        ))}
      </ul>
    </section>
  );
}
