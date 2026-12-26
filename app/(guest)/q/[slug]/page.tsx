import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { getPlace } from "@/lib/data";
import { isSmsEnabled } from "@/lib/sms/config";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { JoinForm } from "./join-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("guest");
  return { title: t("metaJoin") };
}

export default async function GuestQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { slug } = await params;
  const place = await getPlace(slug);
  const t = await getTranslations("guest");

  if (!place) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("queueNotFoundTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("queueNotFoundBody")}</p>
      </Shell>
    );
  }

  return (
    <Shell localeToggle>
      <h1 className="text-28 font-medium">{place.businessName}</h1>
      <JoinForm slug={place.slug} queues={place.queues} smsEnabled={isSmsEnabled()} />
    </Shell>
  );
}