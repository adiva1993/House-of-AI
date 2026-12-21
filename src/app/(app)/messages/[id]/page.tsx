import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadMessages } from "@/lib/chat-data";
import { ChatRoom } from "@/components/chat/chat-room";
import { displayName } from "@/lib/media";
import type { ProfileCard } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data: members } = await supabase
    .from("conversation_members")
    .select("user_id")
    .eq("conversation_id", id)
    .neq("user_id", (claims?.claims?.sub as string) ?? "");
  const peerId = members?.[0]?.user_id;
  if (!peerId) return { title: "Messages" };
  const { data: peer } = await supabase.from("profiles").select("display_name, username").eq("id", peerId).maybeSingle();
  return { title: peer ? `Chat with ${displayName(peer)}` : "Messages" };
}

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await requireProfile();
  const supabase = await createClient();

  // Row-level security only returns chats you are part of.
  const { data: members } = await supabase
    .from("conversation_members")
    .select("user_id, last_read_at")
    .eq("conversation_id", id);
  if (!members?.some((m) => m.user_id === me.id)) notFound();
  const peerMember = members.find((m) => m.user_id !== me.id);
  if (!peerMember) notFound();

  const [{ data: peerProfile }, { data: canSend }, { data: blockedByMe }, initial] = await Promise.all([
    supabase.from("profiles").select("id, username, display_name, avatar_url").eq("id", peerMember.user_id).maybeSingle(),
    supabase.rpc("can_message_user", { target: peerMember.user_id }),
    supabase.from("blocks").select("blocked_id").eq("blocker_id", me.id).eq("blocked_id", peerMember.user_id).maybeSingle(),
    loadMessages(supabase, id),
  ]);

  const peer: ProfileCard = peerProfile ?? {
    id: peerMember.user_id,
    username: null,
    display_name: "SocialBird user",
    avatar_url: null,
  };

  const cantSendReason = canSend
    ? null
    : blockedByMe
      ? "You blocked this person. Unblock them from their profile to message them again."
      : !peerProfile
        ? "You can't message this person."
        : "This person isn't accepting messages from you right now.";

  return (
    <ChatRoom
      key={id}
      conversationId={id}
      me={{ id: me.id, username: me.username, display_name: me.display_name, avatar_url: me.avatar_url }}
      peer={peer}
      initialMessages={initial.messages}
      initialHasMore={initial.hasMore}
      peerLastReadAt={peerMember.last_read_at}
      cantSendReason={cantSendReason}
    />
  );
}
