"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Menu } from "@/components/menu";
import { ReportDialog } from "@/components/report-dialog";
import { setBlock, setFollow, setMute } from "@/app/actions/social";

export function ProfileMenu({
  otherId,
  following,
  muted,
  blocked,
}: {
  otherId: string;
  following: boolean;
  muted: boolean;
  blocked: boolean;
}) {
  const router = useRouter();
  const [reportOpen, setReportOpen] = useState(false);
  const [, start] = useTransition();

  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  const items = blocked
    ? [{ label: "Unblock", onSelect: () => run(() => setBlock(otherId, false)) }]
    : [
        { label: following ? "Unfollow" : "Follow", onSelect: () => run(() => setFollow(otherId, !following)) },
        { label: muted ? "Unmute" : "Mute posts", onSelect: () => run(() => setMute(otherId, !muted)) },
        { label: "Report profile", onSelect: () => setReportOpen(true) },
        {
          label: "Block",
          danger: true,
          onSelect: () => {
            if (confirm("Block this person? You'll stop being friends and won't see each other.")) {
              run(() => setBlock(otherId, true));
            }
          },
        },
      ];

  return (
    <>
      <Menu items={items} label="Profile options" />
      <ReportDialog target={{ type: "profile", id: otherId }} open={reportOpen} onClose={() => setReportOpen(false)} />
    </>
  );
}
