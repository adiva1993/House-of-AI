import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  confirm: "That confirmation link has expired. Sign in or ask for a new one.",
  oauth: "Google sign-in didn't finish. Please try again.",
  google: "Google sign-in isn't set up yet. Use your email for now.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold">Welcome back</h1>
      <p className="mb-6 mt-1 text-muted">Sign in to see what your friends are sharing.</p>
      <LoginForm next={next} error={error ? ERRORS[error] : undefined} />
    </>
  );
}
