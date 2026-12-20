"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signInWithGoogle } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/form-message";

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const [state, action] = useActionState(signIn, error ? { error } : undefined);
  return (
    <>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? "/home"} />
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Email</span>
          <input className="field" type="email" name="email" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Password</span>
          <input className="field" type="password" name="password" autoComplete="current-password" required />
        </label>
        <FormMessage state={state} />
        <SubmitButton>Sign in</SubmitButton>
      </form>
      <Divider />
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next ?? "/home"} />
        <button className="btn btn-ghost w-full" type="submit">Continue with Google</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New to SocialBird?{" "}
        <Link href="/signup" className="font-semibold text-sky hover:underline">Create an account</Link>
      </p>
    </>
  );
}

export function Divider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-line" />
      or
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
