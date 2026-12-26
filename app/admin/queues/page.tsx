import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { QueueManager } from "@/app/host/queue-manager";
import { loadAdminPage } from "@/lib/admin-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: `${t("queues")} · ${t("title")}` };
}

export default async function AdminQueuesPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string }>;
}) {
  const { place } = await searchParams;
  const { admin } = await loadAdminPage(place);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="text-28 font-medium">{t("queues")}</h1>
      <QueueManager businessId={admin.businessId} lines={admin.lines} hideHeading />
    </>
  );
}