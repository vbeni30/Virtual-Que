"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult, MyTicket } from "@/lib/actions/types";
import { fail } from "@/lib/actions/result";
import { zodErrorKey } from "@/lib/actions/zod";
import { notifyQueueAlmostTurn } from "@/lib/notify/almost-turn";
import { dispatchNotify } from "@/lib/notify/dispatch";
import { isSmsEnabled } from "@/lib/sms/config";
import { normalizeEthiopianPhone } from "@/lib/sms/phone";
import { isTicketStatus } from "@/lib/queue";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { TicketStatus } from "@/lib/supabase/database.types";

const slugSchema = z
  .string()
  .trim()
  .min(1, "queueClosed")
  .max(80, "queueClosed")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "queueClosed");

const guestNameSchema = z
  .string()
  .trim()
  .min(1, "guestNameRequired")
  .max(80, "guestNameRequired");

const partySizeSchema = z
  .number()
  .int("partySizeRange")
  .min(1, "partySizeRange")
  .max(10, "partySizeRange");

const ticketIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "ticketNotOnDesk",
  );

const joinSchema = z.object({
  slug: slugSchema,
  guestName: guestNameSchema,
  partySize: partySizeSchema,
  queueId: z.string().uuid().optional(),
  phone: z.string().optional(),
});

type NextStatus = "notified" | "seated" | "no_show" | "left";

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

async function signalQueueChanged(queueId: string) {
  await broadcastQueueChanged(queueId);
  void notifyQueueAlmostTurn(queueId).catch((error) => {
    console.error("almost-turn notify failed", error);
  });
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
  if (!parsed.success) return fail(zodErrorKey(parsed.error));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("signInAgain");

  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, queue_id, status")
    .eq("id", parsed.data)
    .maybeSingle();

  if (error || !ticket) return fail("cannotChangeTicket");

  const { data: queue, error: queueError } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  if (queueError || !queue) return fail("cannotChangeTicket");

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("role")
    .eq("business_id", queue.business_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError || !member) return fail("cannotChangeTicket");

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
      return fail(error ? "generic" : "ticketAlreadyUpdated");
    }

    const eventError = await recordEvent(staff.ticket.id, status);
    if (eventError) {
      console.error(eventError);
      return fail("recordUpdate");
    }

    await signalQueueChanged(staff.ticket.queue_id);
    revalidatePath("/host");
    return { ok: true, data: { ticketId: staff.ticket.id, status } };
  } catch (error) {
    console.error(error);
    return fail("generic");
  }
}

export async function joinQueue(
  slug: string,
  guestName: string,
  partySize: number,
  queueId?: string,
  phone?: string,
): Promise<ActionResult<{ ticketId: string }>> {
  const parsed = joinSchema.safeParse({ slug, guestName, partySize, queueId, phone });
  if (!parsed.success) return fail(zodErrorKey(parsed.error));

  let normalizedPhone: string | null = null;
  if (isSmsEnabled() && parsed.data.phone?.trim()) {
    normalizedPhone = normalizeEthiopianPhone(parsed.data.phone);
    if (!normalizedPhone) return fail("phoneInvalid");
  }

  try {
    const { user } = await guestSession();
    if (!user) return fail("guestSessionFailed");

    const admin = createAdminClient();
    const { data: business, error: businessError } = await admin
      .from("businesses")
      .select("id")
      .eq("slug", parsed.data.slug)
      .maybeSingle();

    if (businessError || !business) return fail("queueClosed");

    const { data: queues, error: queueError } = await admin
      .from("queues")
      .select("id, is_open")
      .eq("business_id", business.id)
      .order("sort_order")
      .order("created_at");

    if (queueError) {
      console.error(queueError);
      return fail("joinFailed");
    }

    const open = (queues ?? []).filter((row) => row.is_open);
    const queue = parsed.data.queueId
      ? open.find((row) => row.id === parsed.data.queueId)
      : open.length === 1
        ? open[0]
        : undefined;

    if (!queue && parsed.data.queueId) return fail("lineClosed");
    if (!queue && open.length > 1) return fail("chooseLine");
    if (!queue) return fail("queueClosed");

    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .insert({
        queue_id: queue.id,
        guest_user_id: user.id,
        guest_name: parsed.data.guestName,
        party_size: parsed.data.partySize,
        phone: normalizedPhone,
        status: "waiting",
      })
      .select("id")
      .single();

    if (ticketError || !ticket) {
      console.error(ticketError);
      return fail("joinFailed");
    }

    const eventError = await recordEvent(ticket.id, "joined");
    if (eventError) {
      console.error(eventError);
      await admin.from("tickets").delete().eq("id", ticket.id);
      return fail("joinFailed");
    }

    if (normalizedPhone) {
      const { error: smsChannelError } = await admin.from("notify_channels").upsert(
        {
          ticket_id: ticket.id,
          kind: "sms",
          endpoint: { phone: normalizedPhone },
        },
        { onConflict: "ticket_id,kind" },
      );
      if (smsChannelError) {
        console.error(smsChannelError);
      }
    }

    await signalQueueChanged(queue.id);
    revalidatePath("/host");
    return { ok: true, data: { ticketId: ticket.id } };
  } catch (error) {
    console.error(error);
    return fail("joinFailed");
  }
}

export async function getMyTicket(
  ticketId: string,
): Promise<ActionResult<MyTicket>> {
  const parsed = ticketIdSchema.safeParse(ticketId);
  if (!parsed.success) return fail("ticketNotFound");

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("ticketNotFound");

    const { data: ticket, error } = await supabase
      .from("tickets")
      .select(
        "id, queue_id, guest_user_id, guest_name, party_size, phone, status, secret_token, created_at, notified_at, done_at",
      )
      .eq("id", parsed.data)
      .maybeSingle();

    if (error || !ticket || ticket.guest_user_id !== user.id) {
      return fail("ticketNotFound");
    }

    if (!isTicketStatus(ticket.status)) return fail("ticketNotFound");

    const { data: queue, error: queueError } = await supabase
      .from("queues")
      .select("id, name, business_id")
      .eq("id", ticket.queue_id)
      .maybeSingle();

    if (queueError || !queue) return fail("ticketNotFound");

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("name, slug, avg_service_minutes, type")
      .eq("id", queue.business_id)
      .maybeSingle();

    if (businessError || !business) return fail("ticketNotFound");

    const { data: position, error: positionError } = await supabase.rpc(
      "get_my_position",
      { ticket_id: ticket.id },
    );

    if (positionError || position == null) {
      if (positionError) console.error(positionError);
      return fail("ticketNotFound");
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
        businessType: business.type,
        queueName: queue.name,
        slug: business.slug,
        secretToken: ticket.secret_token,
      },
    };
  } catch (error) {
    console.error(error);
    return fail("ticketNotFound");
  }
}

export async function leaveQueue(
  ticketId: string,
): Promise<ActionResult<{ ticketId: string }>> {
  const parsed = ticketIdSchema.safeParse(ticketId);
  if (!parsed.success) return fail("ticketNotFound");

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("signInAgain");

    const { data: ticket, error } = await supabase
      .from("tickets")
      .select("id, queue_id, status, guest_user_id")
      .eq("id", parsed.data)
      .maybeSingle();

    if (error || !ticket || ticket.guest_user_id !== user.id) {
      return fail("ticketNotFound");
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
      return fail(updateError ? "generic" : "ticketAlreadyUpdated");
    }

    const eventError = await recordEvent(ticket.id, "left");
    if (eventError) {
      console.error(eventError);
      return fail("recordUpdate");
    }

    await signalQueueChanged(ticket.queue_id);
    revalidatePath("/host");
    return { ok: true, data: { ticketId: ticket.id } };
  } catch (error) {
    console.error(error);
    return fail("generic");
  }
}

export async function notifyGuest(ticketId: string) {
  const result = await applyStatus(ticketId, "notified", ["waiting"]);
  if (result.ok) {
    void dispatchNotify(ticketId).catch((error) => {
      console.error("dispatchNotify failed", error);
    });
  }
  return result;
}

export async function markSeated(ticketId: string) {
  return applyStatus(ticketId, "seated", ["notified"]);
}

export async function markNoShow(ticketId: string) {
  return applyStatus(ticketId, "no_show", ["waiting", "notified"]);
}
