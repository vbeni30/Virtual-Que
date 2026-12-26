import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SettingsForm } from "@/app/admin/settings-form";
import { loadAdminPage } from "@/lib/admin-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: `${t("settings")} · ${t("title")}` };
}

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string }>;
}) {
  const { place } = await searchParams;
  const { admin } = await loadAdminPage(place);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="text-28 font-medium">{t("settings")}</h1>
      <p className="mt-3 text-16 leading-6 text-ink/70">{t("guestJoinPath", { slug: admin.slug })}</p>
      <SettingsForm
        businessId={admin.businessId}
        name={admin.name}
        type={admin.type}
        language={admin.language}
        avgServiceMinutes={admin.avgServiceMinutes}
      />
    </>
  );
}