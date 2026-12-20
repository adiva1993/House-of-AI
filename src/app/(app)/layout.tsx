import { requireProfile } from "@/lib/auth";
import { getPendingRequestCount, getSuggestions, getUnreadNotificationCount } from "@/lib/data";
import { SideNav, MobileTabBar, MobileTopBar } from "@/components/nav";
import { Suggestions } from "@/components/suggestions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireProfile();
  const [unread, requests, suggestions] = await Promise.all([
    getUnreadNotificationCount(me.id),
    getPendingRequestCount(me.id),
    getSuggestions(me.id),
  ]);

  return (
    <div className="mx-auto flex max-w-7xl gap-6 px-3 sm:px-5">
      <SideNav me={me} unread={unread} requests={requests} />
      <main className="min-w-0 flex-1 pb-28 lg:pb-10 lg:pt-5">
        <MobileTopBar />
        {children}
      </main>
      <aside className="sticky top-0 hidden h-dvh w-80 shrink-0 space-y-4 overflow-y-auto py-5 xl:block">
        <Suggestions people={suggestions} />
        <p className="px-2 text-xs text-muted">SocialBird · Share, Connect, Discover</p>
      </aside>
      <MobileTabBar me={me} unread={unread} />
    </div>
  );
}
