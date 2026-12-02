import type { Metadata } from "next";

import { SetupNotice, Shell } from "@/components/shell";
import { getGuestTicket } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { TicketView } from "./ticket-view";
import { ClearSavedTicket } from "./clear-saved-ticket";

export const metadata: Metadata = {
  title: "Your place in line",
};

export default async function GuestTicketPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { slug, token } = await params;
  const ticket = await getGuestTicket(slug, token);

  if (!ticket) {
    return (
      <Shell>
        <h1 className="text-4xl font-semibold tracking-tight">Ticket not found</h1>
        <p className="mt-3 leading-6 text-muted">
          This link does not match a place in line.
        </p>
        <ClearSavedTicket slug={slug} />
      </Shell>
    );
  }

  return (
    <Shell>
      <TicketView slug={slug} token={token} ticket={ticket} />
    </Shell>
  );
}
