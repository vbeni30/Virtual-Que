import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { signOut } from "@/lib/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { LoginFormGate } from "./login-form-gate";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("title") };
}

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

  const t = await getTranslations("auth");
  const tHost = await getTranslations("host");

  return (
    <Shell localeToggle>
      <h1 className="text-28 font-medium">{t("title")}</h1>
      <p className="mt-3 text-16 leading-6 text-ink/70">{t("lead")}</p>
      {notice === "not-a-member" ? (
        <p className="mt-6 text-16 leading-6" role="status">
          {accountEmail ? t("notMemberNamed", { email: accountEmail }) : t("notMember")}
        </p>
      ) : null}
      {notice === "link" ? (
        <p className="mt-6 text-16 leading-6 text-alert" role="alert">
          {t("badLink")}
        </p>
      ) : null}
      {notice === "not-a-member" && accountEmail ? (
        <form action={signOut} className="mt-4">
          <button type="submit" className="text-16 underline">
            {tHost("signOut")}
          </button>
        </form>
      ) : (
        <LoginFormGate localInbox={localInbox} />
      )}
    </Shell>
  );
}