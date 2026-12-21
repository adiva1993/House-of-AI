import type { Metadata } from "next";
import { MessagesSquare } from "lucide-react";

export const metadata: Metadata = { title: "Messages" };

export default function MessagesPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
      <span className="bg-brand-gradient mb-4 flex h-16 w-16 items-center justify-center rounded-full shadow-lg">
        <MessagesSquare className="h-8 w-8 text-white" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold">Your messages</h2>
      <p className="mt-1 max-w-sm text-sm text-muted">
        Pick a chat, or start a new one to send messages, photos, videos, voice notes and any file.
      </p>
    </div>
  );
}
