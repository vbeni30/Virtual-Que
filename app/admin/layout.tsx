import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AdminLayoutClient } from "@/app/admin/admin-layout-client";
import { SetupNotice, Shell } from "@/components/shell";
import { getOwnerBusinessOptions } from "@/lib/admin";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title") };
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const options = await getOwnerBusinessOptions();
  if (!options) redirect("/login");
  if (!options.length) redirect("/host");

  return (
    <Shell admin localeToggle>
      <AdminLayoutClient businesses={options}>{children}</AdminLayoutClient>
    </Shell>
  );
}