"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { fileReport } from "@/app/actions/social";
import { REPORT_REASONS } from "@/lib/constants";

type Target = { type: "post" | "comment" | "scrap" | "profile"; id: string };

export function ReportDialog({
  target,
  open,
  onClose,
}: {
  target: Target;
  open: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]["value"] | "">("");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit() {
    if (!reason) return;
    start(async () => {
      const result = await fileReport({ targetType: target.type, targetId: target.id, reason, details });
      if (result.ok) setDone(true);
      else setError(result.error);
    });
  }

  function close() {
    onClose();
    setTimeout(() => {
      setDone(false);
      setReason("");
      setDetails("");
      setError(null);
    }, 200);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Report"
            className="w-full max-w-md rounded-3xl border border-line bg-bg-2 p-6"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{done ? "Thanks for telling us" : `Report this ${target.type}`}</h2>
              <button onClick={close} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {done ? (
              <p className="text-muted">
                Our team will review it. You can also block this person from their profile so you
                won&apos;t see each other.
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  {REPORT_REASONS.map((r) => (
                    <label
                      key={r.value}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                        reason === r.value ? "border-brand bg-brand/10" : "border-line hover:bg-white/5"
                      }`}
                    >
                      <input
                        type="radio"
                        name="reason"
                        value={r.value}
                        checked={reason === r.value}
                        onChange={() => setReason(r.value)}
                        className="accent-[var(--sb-blue)]"
                      />
                      {r.label}
                    </label>
                  ))}
                </div>
                <textarea
                  className="field mt-3"
                  rows={3}
                  placeholder="Anything else we should know? (optional)"
                  value={details}
                  maxLength={1000}
                  onChange={(e) => setDetails(e.target.value)}
                />
                {error && <p className="mt-2 text-sm text-coral">{error}</p>}
                <button className="btn btn-primary mt-4 w-full" disabled={!reason || pending} onClick={submit}>
                  Send report
                </button>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
