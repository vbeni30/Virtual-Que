import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { getGuestTicket } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";
import { isTurnVenue } from "@/lib/venue-copy";

import { ClearSavedTicket } from "./clear-saved-ticket";
import { TicketView } from "./ticket-view";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; ticketId: string }>;
}): Promise<Metadata> {
  const { slug, ticketId } = await params;
  const t = await getTranslations("guest");
  const ticket = await getGuestTicket(slug, ticketId);
  if (!ticket) return { title: t("metaWaiting") };
  const title =
    ticket.status === "notified"
      ? isTurnVenue(ticket.businessType)
        ? t("metaReadyTurn")
        : t("metaReady")
      : t("metaWaiting");
  return {
    title,
    manifest: `/api/manifest?t=${encodeURIComponent(ticket.secretToken)}`,
  };
}

export default async function GuestTicketPage({
  params,
}: {
  params: Promise<{ slug: string; ticketId: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { slug, ticketId } = await params;
  const ticket = await getGuestTicket(slug, ticketId);
  const t = await getTranslations("guest");

  if (!ticket) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("ticketNotFoundTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("ticketNotFoundBody")}</p>
        <ClearSavedTicket slug={slug} />
      </Shell>
    );
  }

  return (
    <Shell localeToggle>
      <TicketView slug={slug} ticketId={ticketId} ticket={ticket} secretToken={ticket.secretToken} />
    </Shell>
  );
}