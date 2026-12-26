import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { signOut } from "@/lib/actions/auth";
import { getHostDesks } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { QueueBoard } from "./queue-board";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("host");
  return { title: t("title") };
}

export default async function HostPage() {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const desks = await getHostDesks();
  const t = await getTranslations("host");
  const tAdmin = await getTranslations("admin");
  if (!desks) redirect("/login");
  if (!desks.length) redirect("/signup");

  const ownerDesk = desks.find((desk) => desk.role === "owner");

  return (
    <Shell
      desk
      localeToggle
      action={
        <div className="flex items-center gap-4">
          {ownerDesk ? (
            <Link
              href={`/admin/queues?place=${ownerDesk.businessId}`}
              className="text-16 underline"
            >
              {tAdmin("title")}
            </Link>
          ) : null}
          <form action={signOut}>
            <button type="submit" className="text-16 underline">
              {t("signOut")}
            </button>
          </form>
        </div>
      }
    >
      <QueueBoard desks={desks} />
    </Shell>
  );
}