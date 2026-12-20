"use client";

import { AnimatePresence, motion } from "motion/react";

export function FormMessage({ state }: { state?: { error?: string; message?: string } }) {
  const text = state?.error ?? state?.message;
  return (
    <AnimatePresence mode="wait">
      {text && (
        <motion.p
          key={text}
          role={state?.error ? "alert" : "status"}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className={`rounded-xl px-3 py-2 text-sm ${
            state?.error ? "bg-coral/15 text-coral" : "bg-sky/15 text-sky"
          }`}
        >
          {text}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
