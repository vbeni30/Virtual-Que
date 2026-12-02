import type { Metadata } from "next";

import { SetupNotice, Shell } from "@/components/shell";
import { getGuestTicket } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { ClearSavedTicket } from "./clear-saved-ticket";
import { TicketView } from "./ticket-view";

export const metadata: Metadata = {
  title: "Your place in line",
};

export default async function GuestTicketPage({
  params,
}: {
  params: Promise<{ slug: string; ticketId: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { slug, ticketId } = await params;
  const ticket = await getGuestTicket(slug, ticketId);

  if (!ticket) {
    return (
      <Shell>
        <h1 className="text-4xl font-semibold tracking-tight">Ticket not found</h1>
        <p className="mt-3 text-lg leading-7 text-muted">
          This link does not match a place in line.
        </p>
        <ClearSavedTicket slug={slug} />
      </Shell>
    );
  }

  return (
    <Shell>
      <TicketView slug={slug} ticketId={ticketId} ticket={ticket} />
    </Shell>
  );
}
