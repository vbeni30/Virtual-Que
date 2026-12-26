import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { QrSign } from "@/app/admin/qr-sign";
import { loadAdminPage } from "@/lib/admin-page";
import { publicSiteOrigin } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: `${t("qr")} · ${t("title")}` };
}

export default async function AdminQrPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string }>;
}) {
  const { place } = await searchParams;
  const { admin } = await loadAdminPage(place);
  const t = await getTranslations("admin");
  const origin = (await publicSiteOrigin()) ?? "http://localhost:3000";
  const joinUrl = `${origin}/q/${admin.slug}`;

  return (
    <>
      <h1 className="text-28 font-medium print:hidden">{t("qr")}</h1>
      <p className="mt-3 text-16 leading-6 text-ink/70 print:hidden">{t("qrLead")}</p>
      <QrSign businessName={admin.name} joinUrl={joinUrl} slug={admin.slug} />
    </>
  );
}