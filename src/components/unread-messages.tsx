"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const UnreadMessages = createContext(0);

/** Keeps the unread-messages badge live while the app is open. */
export function UnreadMessagesProvider({
  initial,
  userId,
  children,
}: {
  initial: number;
  userId: string;
  children: React.ReactNode;
}) {
  const [count, setCount] = useState(initial);
  const pathname = usePathname();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const refresh = async () => {
      const { data } = await supabase.rpc("unread_message_count");
      if (!cancelled && typeof data === "number") setCount(data);
    };
    void refresh();
    const channel = supabase
      .channel(`unread:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        if ((payload.new as { sender_id?: string }).sender_id !== userId) void refresh();
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_members", filter: `user_id=eq.${userId}` },
        () => void refresh(),
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, () => void refresh())
      .subscribe();
    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [userId, pathname]);

  return <UnreadMessages.Provider value={count}>{children}</UnreadMessages.Provider>;
}

export function useUnreadMessages() {
  return useContext(UnreadMessages);
}
