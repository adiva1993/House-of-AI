"use client";

import { useActionState, useState } from "react";
import { completeOnboarding } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/form-message";
import { COUNTRY_OPTIONS } from "@/lib/countries";

export function OnboardingForm({ displayName }: { displayName: string }) {
  const [state, action] = useActionState(completeOnboarding, undefined);
  const [username, setUsername] = useState("");
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">Username</span>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">@</span>
          <input
            className="field pl-8"
            name="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 24))}
            autoComplete="username"
            minLength={3}
            maxLength={24}
            required
          />
        </div>
        <span className="mt-1 block text-xs text-muted">Letters, numbers and underscores, 3 to 24 characters.</span>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">Display name</span>
        <input className="field" name="displayName" defaultValue={displayName} maxLength={60} required />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">Country (for local news and trends)</span>
        <select className="field" name="country" defaultValue="">
          <option value="">Choose later</option>
          {COUNTRY_OPTIONS.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </label>
      <FormMessage state={state} />
      <SubmitButton>Start exploring</SubmitButton>
    </form>
  );
}
