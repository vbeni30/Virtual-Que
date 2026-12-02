"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isSlug, isUuid, readableQueueError } from "@/lib/queue";
import { createClient } from "@/lib/supabase/server";

export type JoinState = {
  error?: string;
  guestName?: string;
  partySize?: number;
} | null;

export async function joinQueue(
  _prev: JoinState,
  formData: FormData,
): Promise<JoinState> {
  const slug = String(formData.get("slug") ?? "").trim();
  const guestName = String(formData.get("guestName") ?? "").trim();
  const partySize = Number(formData.get("partySize"));

  if (!isSlug(slug)) {
    return { error: "This queue is closed.", guestName, partySize };
  }

  if (!guestName || guestName.length > 80) {
    return { error: "Enter your name.", guestName, partySize };
  }

  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 20) {
    return {
      error: "Party size has to be from 1 to 20.",
      guestName,
      partySize,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_queue", {
    p_slug: slug,
    p_guest_name: guestName,
    p_party_size: partySize,
  });

  if (error) {
    console.error(error);
    return {
      error: readableQueueError(error.message),
      guestName,
      partySize,
    };
  }

  const ticket = Array.isArray(data) ? data[0] : data;
  if (!ticket?.secret_token) {
    return { error: "Could not join the line.", guestName, partySize };
  }

  revalidatePath("/host");
  redirect(`/q/${slug}/t/${ticket.secret_token}`);
}

async function setStatus(
  ticketId: string,
  status: "notified" | "seated" | "no_show",
) {
  if (!isUuid(ticketId)) {
    return { error: "That ticket is not on this desk." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sign in again." };
  }

  const { error } = await supabase.rpc("set_ticket_status", {
    p_ticket_id: ticketId,
    p_status: status,
  });

  if (error) {
    console.error(error);
    return { error: readableQueueError(error.message) };
  }

  revalidatePath("/host");
  return {};
}

export async function notifyTicket(ticketId: string) {
  return setStatus(ticketId, "notified");
}

export async function seatTicket(ticketId: string) {
  return setStatus(ticketId, "seated");
}

export async function markNoShow(ticketId: string) {
  return setStatus(ticketId, "no_show");
}
