"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp, signInWithGoogle } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/form-message";
import { Divider } from "../login/login-form";

export function SignupForm() {
  const [state, action] = useActionState(signUp, undefined);
  return (
    <>
      <form action={action} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Your name</span>
          <input className="field" name="displayName" autoComplete="name" maxLength={60} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Email</span>
          <input className="field" type="email" name="email" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Password</span>
          <input className="field" type="password" name="password" autoComplete="new-password" minLength={8} required />
          <span className="mt-1 block text-xs text-muted">At least 8 characters.</span>
        </label>
        <FormMessage state={state} />
        <SubmitButton>Create account</SubmitButton>
        <p className="text-xs text-muted">You must be 13 or older to join.</p>
      </form>
      <Divider />
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value="/onboarding" />
        <button className="btn btn-ghost w-full" type="submit">Continue with Google</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already a member?{" "}
        <Link href="/login" className="font-semibold text-sky hover:underline">Sign in</Link>
      </p>
    </>
  );
}
