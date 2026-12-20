"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, UserMinus, UserPlus, X } from "lucide-react";
import { acceptFriendRequest, removeFriendship, sendFriendRequest } from "@/app/actions/social";
import type { Relationship } from "@/lib/data";

type State = Relationship["friendship"];

export function FriendButton({
  otherId,
  initial,
  compact = false,
}: {
  otherId: string;
  initial: State;
  compact?: boolean;
}) {
  const [state, setState] = useState<State>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(next: State, action: () => Promise<{ ok: boolean; error?: string }>) {
    const previous = state;
    setState(next);
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setState(previous);
        setError(result.error ?? "Something went wrong.");
      }
    });
  }

  const size = compact ? "px-3 py-1.5 text-xs" : "";

  return (
    <div className="flex flex-col items-end gap-1">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={state}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          className="flex gap-2"
        >
          {state === "none" && (
            <button
              className={`btn btn-primary ${size}`}
              disabled={pending}
              onClick={() => run("request_sent", () => sendFriendRequest(otherId))}
            >
              <UserPlus className="h-4 w-4" aria-hidden /> {compact ? "Add" : "Add friend"}
            </button>
          )}
          {state === "request_sent" && (
            <button
              className={`btn btn-ghost ${size}`}
              disabled={pending}
              onClick={() => run("none", () => removeFriendship(otherId))}
              title="Cancel request"
            >
              <Clock className="h-4 w-4" aria-hidden /> Requested
            </button>
          )}
          {state === "request_received" && (
            <>
              <button
                className={`btn btn-primary ${size}`}
                disabled={pending}
                onClick={() => run("friends", () => acceptFriendRequest(otherId))}
              >
                <Check className="h-4 w-4" aria-hidden /> Accept
              </button>
              <button
                className={`btn btn-ghost ${size}`}
                disabled={pending}
                onClick={() => run("none", () => removeFriendship(otherId))}
                aria-label="Decline request"
              >
                <X className="h-4 w-4" aria-hidden />
                {!compact && "Decline"}
              </button>
            </>
          )}
          {state === "friends" && (
            <button
              className={`btn btn-ghost group ${size}`}
              disabled={pending}
              onClick={() => {
                if (confirm("Remove this person from your friends?")) {
                  run("none", () => removeFriendship(otherId));
                }
              }}
            >
              <Check className="h-4 w-4 text-sky group-hover:hidden" aria-hidden />
              <UserMinus className="hidden h-4 w-4 text-coral group-hover:block" aria-hidden />
              Friends
            </button>
          )}
        </motion.div>
      </AnimatePresence>
      {error && <p className="text-xs text-coral" role="alert">{error}</p>}
    </div>
  );
}
