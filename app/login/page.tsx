import type { Metadata } from "next";

import { SetupNotice, Shell } from "@/components/shell";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { LoginFormGate } from "./login-form-gate";

export const metadata: Metadata = {
  title: "Staff sign in",
};

export default function LoginPage() {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  return (
    <Shell>
      <h1 className="text-4xl font-semibold tracking-tight">Staff sign in</h1>
      <p className="mt-3 leading-6 text-muted">
        The desk is for people who work the counter.
      </p>
      <LoginFormGate />
    </Shell>
  );
}
