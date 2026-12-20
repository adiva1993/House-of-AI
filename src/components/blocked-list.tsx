"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setBlock } from "@/app/actions/social";
import type { ProfileCard } from "@/lib/types";

export function BlockedList({ people }: { people: ProfileCard[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <section className="glass rounded-card p-5">
      <h2 className="font-semibold">Blocked people</h2>
      <p className="mb-3 text-sm text-muted">Blocked people can&apos;t see your profile, posts or scraps, and you won&apos;t see theirs.</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted">You haven&apos;t blocked anyone.</p>
      ) : (
        <ul className="divide-y divide-line">
          {people.map((p, i) => (
            <li key={p.id} className="flex items-center justify-between py-2.5">
              <span className="text-sm">Blocked user {i + 1}</span>
              <button
                className="btn btn-ghost px-3 py-1.5 text-xs"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    await setBlock(p.id, false);
                    router.refresh();
                  })
                }
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
