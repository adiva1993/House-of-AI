"use client";

import { useState, useTransition } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { startConversation } from "@/app/actions/messages";

/** Opens the chat with this person. */
export function MessageButton({ otherId }: { otherId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="btn btn-ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startConversation(otherId);
            if (result && !result.ok) setError(result.error);
          })
        }
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <MessageCircle className="h-4 w-4" aria-hidden />}
        Message
      </button>
      {error && <p className="max-w-56 text-right text-xs text-coral" role="alert">{error}</p>}
    </div>
  );
}
