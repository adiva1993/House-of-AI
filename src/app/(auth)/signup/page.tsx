import type { Metadata } from "next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Join" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Join SocialBird</h1>
      <p className="mb-6 mt-1 text-muted">Share, connect and discover with your friends.</p>
      <SignupForm />
    </>
  );
}
