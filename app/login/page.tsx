import type { Metadata } from "next";

import { SetupNotice, Shell } from "@/components/shell";
import { signOut } from "@/lib/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { LoginFormGate } from "./login-form-gate";

export const metadata: Metadata = {
  title: "Staff sign in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { notice } = await searchParams;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const localInbox = supabaseUrl.includes("127.0.0.1") || supabaseUrl.includes("localhost");

  let accountEmail: string | null = null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && !user.is_anonymous) accountEmail = user.email ?? null;

  return (
    <Shell>
      <h1 className="text-4xl font-semibold tracking-tight">Staff sign in</h1>
      <p className="mt-3 text-lg leading-7 text-muted">
        We will email you a link. No password.
      </p>
      {notice === "not-a-member" ? (
        <p className="mt-6 text-lg leading-7" role="status">
          {accountEmail ? `${accountEmail} is not on a team yet. ` : "This account is not on a team yet. "}
          An owner has to add you before the desk opens.
        </p>
      ) : null}
      {notice === "link" ? (
        <p className="mt-6 text-lg leading-7 text-pine-deep" role="alert">
          That sign-in link did not work. Request a new one.
        </p>
      ) : null}
      {notice === "not-a-member" && accountEmail ? (
        <form action={signOut} className="mt-4">
          <button type="submit" className="text-base underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      ) : (
        <LoginFormGate localInbox={localInbox} />
      )}
    </Shell>
  );
}
