import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { StaffManager } from "@/app/host/staff-manager";
import { loadAdminPage } from "@/lib/admin-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: `${t("staff")} · ${t("title")}` };
}

export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string }>;
}) {
  const { place } = await searchParams;
  const { admin } = await loadAdminPage(place);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="text-28 font-medium">{t("staff")}</h1>
      <StaffManager
        businessId={admin.businessId}
        currentUserId={admin.currentUserId}
        people={admin.people}
        invites={admin.invites}
        hideHeading
      />
    </>
  );
}