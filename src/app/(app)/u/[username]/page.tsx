import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cake, Heart, Lock, MapPin } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getFriends, getProfilePosts, getRelationship } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { PostCard } from "@/components/post-card";
import { FriendButton } from "@/components/friend-button";
import { ProfileMenu } from "@/components/profile-menu";
import { MessageButton } from "@/components/message-button";
import { Scrapbook, type ScrapWithAuthor } from "@/components/scrapbook";
import { FadeIn } from "@/components/fade-in";
import { RELATIONSHIP_OPTIONS } from "@/lib/constants";
import { countryFlag, countryName } from "@/lib/countries";
import { displayName, mediaUrl } from "@/lib/media";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

const TABS = [
  { id: "posts", label: "Posts" },
  { id: "scrapbook", label: "Scrapbook" },
  { id: "friends", label: "Friends" },
  { id: "about", label: "About" },
] as const;

export default async function ProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((t) => t.id === tabParam)?.id ?? "posts";
  const me = await requireProfile();
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", decodeURIComponent(username))
    .maybeSingle();
  if (!profile) notFound();

  const isMe = profile.id === me.id;
  const relationship = isMe ? null : await getRelationship(me.id, profile.id);
  const isFriend = relationship?.friendship === "friends";
  const canSeeContent = isMe || !profile.is_private || isFriend;

  const [friendCountRes, followerCountRes] = await Promise.all([
    supabase
      .from("friendships")
      .select("requester_id", { count: "exact", head: true })
      .eq("status", "accepted")
      .or(`requester_id.eq.${profile.id},addressee_id.eq.${profile.id}`),
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", profile.id),
  ]);

  const privacy = (profile.field_privacy ?? {}) as Record<string, string>;
  const canSee = (field: string, fallback: "everyone" | "friends" | "only_me") => {
    const level = privacy[field] ?? fallback;
    return isMe || level === "everyone" || (level === "friends" && isFriend);
  };
  const relationshipLabel = RELATIONSHIP_OPTIONS.find((r) => r.value === profile.relationship_status)?.label;
  const cover = mediaUrl(profile.cover_url);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <FadeIn className="glass overflow-hidden rounded-card">
        <div className="relative h-40 sm:h-56">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="bg-brand-gradient h-full w-full opacity-80" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg/70 to-transparent" />
        </div>
        <div className="px-5 pb-5">
          <div className="relative z-10 -mt-14 flex flex-wrap items-end gap-4">
            <Avatar profile={profile} size={112} ring className="shadow-2xl" />
            <div className="ml-auto flex items-center gap-2 pb-2">
              {isMe ? (
                <Link href="/settings" className="btn btn-ghost">Edit profile</Link>
              ) : relationship?.blockedByMe ? null : (
                <>
                  {(profile.who_can_message === "everyone" ||
                    (profile.who_can_message === "friends" && isFriend)) && <MessageButton otherId={profile.id} />}
                  <FriendButton otherId={profile.id} initial={relationship!.friendship} />
                </>
              )}
              {!isMe && relationship && (
                <ProfileMenu
                  otherId={profile.id}
                  following={relationship.following}
                  muted={relationship.mutedByMe}
                  blocked={relationship.blockedByMe}
                />
              )}
            </div>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{displayName(profile)}</h1>
          <p className="text-muted">
            @{profile.username}
            {profile.is_private && <Lock className="ml-1.5 inline h-3.5 w-3.5" aria-label="Private profile" />}
          </p>
          {profile.bio && <p className="mt-3 max-w-xl">{profile.bio}</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {profile.city && canSee("city", "everyone") && (
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" aria-hidden />{profile.city}</span>
            )}
            {profile.country && (
              <span>{countryFlag(profile.country)} {countryName(profile.country)}</span>
            )}
            {relationshipLabel && canSee("relationship_status", "friends") && (
              <span className="flex items-center gap-1"><Heart className="h-4 w-4" aria-hidden />{relationshipLabel}</span>
            )}
            {profile.birthday && canSee("birthday", "friends") && (
              <span className="flex items-center gap-1">
                <Cake className="h-4 w-4" aria-hidden />
                {new Date(`${profile.birthday}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}
              </span>
            )}
          </div>
          <div className="mt-4 flex gap-5 text-sm">
            <Link href={`/u/${profile.username}?tab=friends`} className="hover:underline">
              <strong>{friendCountRes.count ?? 0}</strong> <span className="text-muted">friends</span>
            </Link>
            <span>
              <strong>{followerCountRes.count ?? 0}</strong> <span className="text-muted">followers</span>
            </span>
          </div>
        </div>
        <nav className="flex border-t border-line px-2" aria-label="Profile sections">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={`/u/${profile.username}${t.id === "posts" ? "" : `?tab=${t.id}`}`}
              className={`relative px-4 py-3 text-sm font-medium ${tab === t.id ? "text-ink" : "text-muted hover:text-ink"}`}
              aria-current={tab === t.id ? "page" : undefined}
            >
              {t.label}
              {tab === t.id && <span className="bg-brand-gradient absolute inset-x-3 bottom-0 h-0.5 rounded-full" />}
            </Link>
          ))}
        </nav>
      </FadeIn>

      {relationship?.blockedByMe ? (
        <Notice title="You blocked this person" text="Unblock them from the menu above to see their profile again." />
      ) : !canSeeContent ? (
        <Notice title="This profile is private" text="Add them as a friend to see their posts, scraps and friends." />
      ) : tab === "posts" ? (
        <PostsTab profileId={profile.id} viewerId={me.id} />
      ) : tab === "scrapbook" ? (
        <ScrapbookTab profileId={profile.id} me={me} whoCanScrap={profile.who_can_scrap} isFriend={isFriend} isMe={isMe} />
      ) : tab === "friends" ? (
        <FriendsTab profileId={profile.id} />
      ) : (
        <section className="glass rounded-card p-5">
          <h2 className="mb-2 font-semibold">About me</h2>
          <p className="whitespace-pre-wrap text-muted">{profile.about || "Nothing here yet."}</p>
          {profile.interests.length > 0 && (
            <>
              <h3 className="mb-2 mt-5 font-semibold">Interests</h3>
              <div className="flex flex-wrap gap-2">
                {profile.interests.map((i) => (
                  <span key={i} className="rounded-full border border-line bg-white/5 px-3 py-1 text-sm">{i}</span>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="glass rounded-card p-10 text-center">
      <Lock className="mx-auto mb-3 h-8 w-8 text-muted" aria-hidden />
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}

async function PostsTab({ profileId, viewerId }: { profileId: string; viewerId: string }) {
  const posts = await getProfilePosts(profileId, viewerId);
  if (posts.length === 0) return <Notice title="No posts yet" text="When posts are shared, they'll show up here." />;
  return (
    <div className="space-y-4">
      {posts.map((p, i) => (
        <PostCard key={p.id} post={p} viewerId={viewerId} index={i} />
      ))}
    </div>
  );
}

async function ScrapbookTab({
  profileId,
  me,
  whoCanScrap,
  isFriend,
  isMe,
}: {
  profileId: string;
  me: { id: string; username: string | null; display_name: string; avatar_url: string | null };
  whoCanScrap: string;
  isFriend: boolean;
  isMe: boolean;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("scraps")
    .select("id, body, created_at, author:profiles!scraps_author_id_fkey(id, username, display_name, avatar_url)")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(50);
  const canWrite = isMe || whoCanScrap === "everyone" || (whoCanScrap === "friends" && isFriend);
  return (
    <Scrapbook
      profileId={profileId}
      me={me}
      scraps={(data ?? []) as unknown as ScrapWithAuthor[]}
      canWrite={canWrite}
      isOwner={isMe}
    />
  );
}

async function FriendsTab({ profileId }: { profileId: string }) {
  const friends = await getFriends(profileId);
  if (friends.length === 0) return <Notice title="No friends yet" text="Friends will show up here." />;
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {friends.map((f, i) => (
        <FadeIn key={f.id} delay={i * 0.03}>
          <Link href={`/u/${f.username}`} className="glass flex flex-col items-center rounded-card p-4 text-center transition-transform hover:-translate-y-0.5">
            <Avatar profile={f} size={72} />
            <span className="mt-2 w-full truncate font-semibold">{displayName(f)}</span>
            <span className="w-full truncate text-xs text-muted">@{f.username}</span>
          </Link>
        </FadeIn>
      ))}
    </section>
  );
}
