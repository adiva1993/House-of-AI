"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Bell, Home, LogOut, MessageCircle, Settings, UserRound, Users } from "lucide-react";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/avatar";
import { signOut } from "@/app/actions/auth";
import { displayName } from "@/lib/media";
import { useUnreadMessages } from "@/components/unread-messages";
import type { Profile } from "@/lib/types";

type NavProps = { me: Profile; unread: number; requests?: number };

function items(me: Profile, unread: number, requests = 0, pathname = "", messages = 0) {
  if (pathname.startsWith("/notifications")) unread = 0;
  return [
    { href: "/home", label: "Home", icon: Home, badge: 0 },
    { href: "/messages", label: "Messages", icon: MessageCircle, badge: messages },
    { href: "/friends", label: "Friends", icon: Users, badge: requests },
    { href: "/notifications", label: "Notifications", icon: Bell, badge: unread },
    { href: `/u/${me.username}`, label: "Profile", icon: UserRound, badge: 0 },
    { href: "/settings", label: "Settings", icon: Settings, badge: 0 },
  ];
}

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      className="ml-auto min-w-5 rounded-full bg-coral px-1.5 text-center text-xs font-bold leading-5 text-white"
    >
      {count > 99 ? "99+" : count}
    </motion.span>
  );
}

export function SideNav({ me, unread, requests }: NavProps) {
  const pathname = usePathname();
  const messages = useUnreadMessages();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col py-5 lg:flex">
      <div className="px-3 pb-6">
        <Logo href="/home" />
      </div>
      <nav className="flex flex-col gap-1">
        {items(me, unread, requests, pathname, messages).map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex items-center gap-3 rounded-2xl px-4 py-3 font-medium transition-colors ${
                active ? "text-white" : "text-muted hover:bg-white/5 hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 -z-10 rounded-2xl border border-white/10 bg-white/[0.08]"
                  transition={{ type: "spring", stiffness: 400, damping: 34 }}
                />
              )}
              <item.icon className={`h-5 w-5 ${active ? "text-sky" : ""}`} aria-hidden />
              {item.label}
              <Badge count={item.badge} />
            </Link>
          );
        })}
      </nav>
      <div className="glass mt-auto flex items-center gap-3 rounded-2xl p-3">
        <Avatar profile={me} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{displayName(me)}</p>
          <p className="truncate text-xs text-muted">@{me.username}</p>
        </div>
        <form action={signOut}>
          <button className="rounded-full p-2 text-muted hover:bg-white/10 hover:text-ink" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}

export function MobileTabBar({ me, unread }: NavProps) {
  const pathname = usePathname();
  const messages = useUnreadMessages();
  const tabs = items(me, unread, 0, pathname, messages).filter((i) => i.href !== "/settings");
  return (
    <nav className="glass fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-3xl px-2 py-2 lg:hidden">
      {tabs.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] ${
              active ? "text-white" : "text-muted"
            }`}
          >
            {active && (
              <motion.span
                layoutId="tab-active"
                className="absolute inset-0 -z-10 rounded-2xl bg-white/10"
                transition={{ type: "spring", stiffness: 400, damping: 34 }}
              />
            )}
            <span className="relative">
              <item.icon className={`h-5 w-5 ${active ? "text-sky" : ""}`} aria-hidden />
              {item.badge > 0 && (
                <span className="absolute -right-2 -top-1 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-bg" />
              )}
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileTopBar() {
  return (
    <header className="sticky top-0 z-30 -mx-3 mb-1 flex items-center justify-between bg-bg/70 px-4 py-3 backdrop-blur-xl sm:-mx-5 lg:hidden">
      <Logo href="/home" size="sm" />
      <div className="flex items-center gap-1">
        <Link href="/settings" className="rounded-full p-2 text-muted hover:bg-white/10" aria-label="Settings">
          <Settings className="h-5 w-5" />
        </Link>
        <form action={signOut}>
          <button className="rounded-full p-2 text-muted hover:bg-white/10" aria-label="Sign out">
            <LogOut className="h-5 w-5" />
          </button>
        </form>
      </div>
    </header>
  );
}
