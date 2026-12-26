import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { claimTicket } from "@/lib/actions/ticket-claim";
import { SetupNotice, Shell } from "@/components/shell";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

export default async function RecoverTicketPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { token } = await params;
  const result = await claimTicket(token);
  const t = await getTranslations("guest");

  if (!result.ok) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("ticketNotFoundTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("ticketNotFoundBody")}</p>
      </Shell>
    );
  }

  redirect(`/q/${result.data.slug}/t/${result.data.ticketId}`);
}