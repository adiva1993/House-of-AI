"use client";

import { usePathname } from "next/navigation";

/** Renders its children except on pages under the given path. */
export function HideOn({ path, children }: { path: string; children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === path || pathname.startsWith(`${path}/`)) return null;
  return <>{children}</>;
}
