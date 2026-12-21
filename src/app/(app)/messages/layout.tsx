import { requireProfile } from "@/lib/auth";
import { getFriends, getInbox } from "@/lib/data";
import { MessengerShell } from "@/components/chat/messenger-shell";

export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const me = await requireProfile();
  const [inbox, friends] = await Promise.all([getInbox(me.id), getFriends(me.id, 100)]);
  return (
    <MessengerShell inbox={inbox} friends={friends} userId={me.id}>
      {children}
    </MessengerShell>
  );
}
