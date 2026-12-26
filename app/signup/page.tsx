import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { SetupForm } from "./setup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signup");
  return { title: t("title") };
}

export default async function SignupPage() {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const t = await getTranslations("signup");

  return (
    <Shell localeToggle>
      <h1 className="text-28 font-medium">{t("title")}</h1>
      <p className="mt-3 text-16 leading-6 text-ink/70">{t("lead")}</p>
      <SetupForm />
    </Shell>
  );
}