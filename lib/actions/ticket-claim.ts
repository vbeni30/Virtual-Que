"use server";

import { fail } from "@/lib/actions/result";
import type { ActionResult } from "@/lib/actions/types";
import { isSecretToken, isTicketStatus } from "@/lib/queue";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

async function ensureGuestUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) return user;

  const signedIn = await supabase.auth.signInAnonymously();
  if (signedIn.error || !signedIn.data.user) {
    console.error(signedIn.error);
    return null;
  }

  return signedIn.data.user;
}

export async function claimTicket(
  token: string,
): Promise<ActionResult<{ slug: string; ticketId: string }>> {
  if (!isSecretToken(token)) return fail("ticketNotFound");

  const user = await ensureGuestUser();
  if (!user) return fail("guestSessionFailed");

  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, status, queue_id")
    .eq("secret_token", token)
    .maybeSingle();

  if (error || !ticket) {
    if (error) console.error(error);
    return fail("ticketNotFound");
  }

  if (!isTicketStatus(ticket.status) || (ticket.status !== "waiting" && ticket.status !== "notified")) {
    return fail("ticketNotFound");
  }

  const { error: claimError } = await admin
    .from("tickets")
    .update({ guest_user_id: user.id })
    .eq("id", ticket.id)
    .eq("secret_token", token);

  if (claimError) {
    console.error(claimError);
    return fail("generic");
  }

  const { data: queue, error: queueError } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  if (queueError || !queue) {
    if (queueError) console.error(queueError);
    return fail("ticketNotFound");
  }

  const { data: business, error: businessError } = await admin
    .from("businesses")
    .select("slug")
    .eq("id", queue.business_id)
    .maybeSingle();

  if (businessError || !business) {
    if (businessError) console.error(businessError);
    return fail("ticketNotFound");
  }

  return { ok: true, data: { slug: business.slug, ticketId: ticket.id } };
}