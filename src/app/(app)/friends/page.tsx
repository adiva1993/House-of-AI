import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getFriends } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { FriendButton } from "@/components/friend-button";
import { FadeIn } from "@/components/fade-in";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

export const metadata: Metadata = { title: "Friends" };

const CARD = "id, username, display_name, avatar_url";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireProfile();
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 40);
  const supabase = await createClient();

  const [{ data: incoming }, { data: outgoing }, friends] = await Promise.all([
    supabase.from("friendships").select("requester_id").eq("addressee_id", me.id).eq("status", "pending"),
    supabase.from("friendships").select("addressee_id").eq("requester_id", me.id).eq("status", "pending"),
    getFriends(me.id, 200),
  ]);

  const incomingIds = (incoming ?? []).map((r) => r.requester_id);
  const outgoingIds = (outgoing ?? []).map((r) => r.addressee_id);
  const ids = [...incomingIds, ...outgoingIds];
  const { data: requestProfiles } = ids.length
    ? await supabase.from("profiles").select(CARD).in("id", ids)
    : { data: [] as ProfileCard[] };
  const byId = new Map((requestProfiles ?? []).map((p) => [p.id, p]));

  let results: ProfileCard[] = [];
  if (query.length >= 2) {
    const safe = query.replace(/[%_,()]/g, " ");
    const { data } = await supabase
      .from("profiles")
      .select(CARD)
      .not("username", "is", null)
      .neq("id", me.id)
      .or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`)
      .limit(20);
    results = data ?? [];
  }
  const friendIds = new Set(friends.map((f) => f.id));
  const stateFor = (id: string) =>
    friendIds.has(id)
      ? "friends"
      : incomingIds.includes(id)
        ? "request_received"
        : outgoingIds.includes(id)
          ? "request_sent"
          : "none";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <FadeIn>
        <form className="glass flex items-center gap-3 rounded-card p-3" role="search">
          <Search className="ml-2 h-5 w-5 text-muted" aria-hidden />
          <input
            name="q"
            defaultValue={query}
            placeholder="Find people by name or username"
            className="flex-1 bg-transparent py-2 outline-none placeholder:text-muted"
            aria-label="Find people"
          />
          <button className="btn btn-primary">Search</button>
        </form>
      </FadeIn>

      {query.length >= 2 && (
        <PeopleList
          title={`Results for "${query}"`}
          people={results}
          empty="No one found. Try another name."
          state={stateFor}
        />
      )}

      {incomingIds.length > 0 && (
        <PeopleList
          title="Friend requests"
          people={incomingIds.map((id) => byId.get(id)).filter(Boolean) as ProfileCard[]}
          state={() => "request_received"}
        />
      )}
      {outgoingIds.length > 0 && (
        <PeopleList
          title="Requests you sent"
          people={outgoingIds.map((id) => byId.get(id)).filter(Boolean) as ProfileCard[]}
          state={() => "request_sent"}
        />
      )}
      <PeopleList
        title={`Your friends (${friends.length})`}
        people={friends}
        empty="No friends yet. Search for people you know above."
        state={() => "friends"}
      />
    </div>
  );
}

function PeopleList({
  title,
  people,
  empty,
  state,
}: {
  title: string;
  people: ProfileCard[];
  empty?: string;
  state: (id: string) => "none" | "friends" | "request_sent" | "request_received";
}) {
  return (
    <FadeIn className="glass rounded-card p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {people.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar profile={p} size={48} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{displayName(p)}</span>
                  <span className="block truncate text-sm text-muted">@{p.username}</span>
                </span>
              </Link>
              <FriendButton otherId={p.id} initial={state(p.id)} compact />
            </li>
          ))}
        </ul>
      )}
    </FadeIn>
  );
}
