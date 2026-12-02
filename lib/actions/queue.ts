"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult, MyTicket } from "@/lib/actions/types";
import { isTicketStatus } from "@/lib/queue";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { TicketStatus } from "@/lib/supabase/database.types";

const slugSchema = z
  .string()
  .trim()
  .min(1, "This queue is closed.")
  .max(80, "This queue is closed.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "This queue is closed.");

const guestNameSchema = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(80, "Enter your name.");

const partySizeSchema = z
  .number()
  .int("Party size has to be from 1 to 20.")
  .min(1, "Party size has to be from 1 to 20.")
  .max(20, "Party size has to be from 1 to 20.");

const ticketIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "That ticket is not on this desk.",
  );

const joinSchema = z.object({
  slug: slugSchema,
  guestName: guestNameSchema,
  partySize: partySizeSchema,
});

type NextStatus = "notified" | "seated" | "no_show" | "left";

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Check that and try again.";
}

function statusPatch(status: NextStatus) {
  const now = new Date().toISOString();
  if (status === "notified") return { status, notified_at: now };
  return { status, done_at: now };
}

async function recordEvent(ticketId: string, type: string) {
  const admin = createAdminClient();
  const { error } = await admin.from("events").insert({
    ticket_id: ticketId,
    type,
  });
  return error;
}

/** Queue id only. Names, phones, and ticket ids stay in the database. */
async function broadcastQueueChanged(queueId: string) {
  const admin = createAdminClient();
  const channel = admin.channel(`queue:${queueId}`, {
    config: { private: false },
  });

  try {
    const result = await channel.httpSend("queue_changed", { queueId });
    if (!result.success) {
      console.error("queue broadcast failed", result.status, result.error);
    }
  } catch (error) {
    console.error("queue broadcast failed", error);
  } finally {
    await admin.removeChannel(channel);
  }
}

async function guestSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) return { supabase, user: data.user };

  const signedIn = await supabase.auth.signInAnonymously();
  if (signedIn.error || !signedIn.data.user) {
    console.error(signedIn.error);
    return { supabase, user: null };
  }

  return { supabase, user: signedIn.data.user };
}

async function staffTicket(ticketId: string) {
  const parsed = ticketIdSchema.safeParse(ticketId);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Sign in again.");

  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, queue_id, status")
    .eq("id", parsed.data)
    .maybeSingle();

  if (error || !ticket) return fail("You cannot change that ticket.");

  const { data: queue, error: queueError } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  if (queueError || !queue) return fail("You cannot change that ticket.");

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("role")
    .eq("business_id", queue.business_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError || !member) return fail("You cannot change that ticket.");

  return { ok: true as const, supabase, ticket };
}

async function applyStatus(
  ticketId: string,
  status: Exclude<NextStatus, "left">,
  from: TicketStatus[],
): Promise<ActionResult<{ ticketId: string; status: Exclude<NextStatus, "left"> }>> {
  try {
    const staff = await staffTicket(ticketId);
    if (!staff.ok) return staff;

    const { data, error } = await staff.supabase
      .from("tickets")
      .update(statusPatch(status))
      .eq("id", staff.ticket.id)
      .in("status", from)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      if (error) console.error(error);
      return fail(
        error ? "Something went wrong. Try again." : "That ticket was already updated.",
      );
    }

    const eventError = await recordEvent(staff.ticket.id, status);
    if (eventError) {
      console.error(eventError);
      return fail("Could not record that update.");
    }

    await broadcastQueueChanged(staff.ticket.queue_id);
    revalidatePath("/host");
    return { ok: true, data: { ticketId: staff.ticket.id, status } };
  } catch (error) {
    console.error(error);
    return fail("Something went wrong. Try again.");
  }
}

export async function joinQueue(
  slug: string,
  guestName: string,
  partySize: number,
): Promise<ActionResult<{ ticketId: string }>> {
  const parsed = joinSchema.safeParse({ slug, guestName, partySize });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { user } = await guestSession();
    if (!user) return fail("Could not start a guest session.");

    const admin = createAdminClient();
    const { data: business, error: businessError } = await admin
      .from("businesses")
      .select("id")
      .eq("slug", parsed.data.slug)
      .maybeSingle();

    if (businessError || !business) return fail("This queue is closed.");

    const { data: queues, error: queueError } = await admin
      .from("queues")
      .select("id, is_open")
      .eq("business_id", business.id)
      .order("created_at");

    if (queueError) {
      console.error(queueError);
      return fail("Could not join the line.");
    }

    const queue = queues?.find((row) => row.is_open);
    if (!queue) return fail("This queue is closed.");

    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .insert({
        queue_id: queue.id,
        guest_user_id: user.id,
        guest_name: parsed.data.guestName,
        party_size: parsed.data.partySize,
        status: "waiting",
      })
      .select("id")
      .single();

    if (ticketError || !ticket) {
      console.error(ticketError);
      return fail("Could not join the line.");
    }

    const eventError = await recordEvent(ticket.id, "joined");
    if (eventError) {
      console.error(eventError);
      await admin.from("tickets").delete().eq("id", ticket.id);
      return fail("Could not join the line.");
    }

    revalidatePath("/host");
    return { ok: true, data: { ticketId: ticket.id } };
  } catch (error) {
    console.error(error);
    return fail("Could not join the line.");
  }
}

export async function getMyTicket(
  ticketId: string,
): Promise<ActionResult<MyTicket>> {
  const parsed = ticketIdSchema.safeParse(ticketId);
  if (!parsed.success) return fail("Ticket not found.");

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Ticket not found.");

    const { data: ticket, error } = await supabase
      .from("tickets")
      .select(
        "id, queue_id, guest_user_id, guest_name, party_size, phone, status, created_at, notified_at, done_at",
      )
      .eq("id", parsed.data)
      .maybeSingle();

    if (error || !ticket || ticket.guest_user_id !== user.id) {
      return fail("Ticket not found.");
    }

    if (!isTicketStatus(ticket.status)) return fail("Ticket not found.");

    const { data: queue, error: queueError } = await supabase
      .from("queues")
      .select("id, name, business_id")
      .eq("id", ticket.queue_id)
      .maybeSingle();

    if (queueError || !queue) return fail("Ticket not found.");

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("name, slug, avg_service_minutes")
      .eq("id", queue.business_id)
      .maybeSingle();

    if (businessError || !business) return fail("Ticket not found.");

    const { data: position, error: positionError } = await supabase.rpc(
      "get_my_position",
      { ticket_id: ticket.id },
    );

    if (positionError || position == null) {
      if (positionError) console.error(positionError);
      return fail("Ticket not found.");
    }

    return {
      ok: true,
      data: {
        id: ticket.id,
        queueId: ticket.queue_id,
        guestName: ticket.guest_name,
        partySize: ticket.party_size,
        phone: ticket.phone,
        status: ticket.status,
        createdAt: ticket.created_at,
        notifiedAt: ticket.notified_at,
        doneAt: ticket.done_at,
        position,
        estimatedWaitMinutes: position * business.avg_service_minutes,
        avgServiceMinutes: business.avg_service_minutes,
        businessName: business.name,
        queueName: queue.name,
        slug: business.slug,
      },
    };
  } catch (error) {
    console.error(error);
    return fail("Ticket not found.");
  }
}

export async function leaveQueue(
  ticketId: string,
): Promise<ActionResult<{ ticketId: string }>> {
  const parsed = ticketIdSchema.safeParse(ticketId);
  if (!parsed.success) return fail("Ticket not found.");

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Sign in again.");

    const { data: ticket, error } = await supabase
      .from("tickets")
      .select("id, queue_id, status, guest_user_id")
      .eq("id", parsed.data)
      .maybeSingle();

    if (error || !ticket || ticket.guest_user_id !== user.id) {
      return fail("Ticket not found.");
    }

    const admin = createAdminClient();
    const { data: updated, error: updateError } = await admin
      .from("tickets")
      .update(statusPatch("left"))
      .eq("id", ticket.id)
      .eq("guest_user_id", user.id)
      .in("status", ["waiting", "notified"])
      .select("id")
      .maybeSingle();

    if (updateError || !updated) {
      if (updateError) console.error(updateError);
      return fail(
        updateError
          ? "Something went wrong. Try again."
          : "That ticket was already updated.",
      );
    }

    const eventError = await recordEvent(ticket.id, "left");
    if (eventError) {
      console.error(eventError);
      return fail("Could not record that update.");
    }

    await broadcastQueueChanged(ticket.queue_id);
    revalidatePath("/host");
    return { ok: true, data: { ticketId: ticket.id } };
  } catch (error) {
    console.error(error);
    return fail("Something went wrong. Try again.");
  }
}

export async function notifyGuest(ticketId: string) {
  return applyStatus(ticketId, "notified", ["waiting"]);
}

export async function markSeated(ticketId: string) {
  return applyStatus(ticketId, "seated", ["notified"]);
}

export async function markNoShow(ticketId: string) {
  return applyStatus(ticketId, "no_show", ["waiting", "notified"]);
}
