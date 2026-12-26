import "server-only";

import * as push from "@/lib/notify/push";
import * as sms from "@/lib/notify/sms";
import * as telegram from "@/lib/notify/telegram";
import type {
  NotifyChannelRow,
  NotifyKind,
  NotifyTicket,
  NotifyChannelSender,
} from "@/lib/notify/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { isTicketStatus } from "@/lib/queue";

const senders: Record<NotifyKind, NotifyChannelSender> = {
  push,
  telegram,
  sms,
};

function eventType(kind: NotifyKind, outcome: "sent" | "failed") {
  return `${kind}_${outcome}` as const;
}

async function recordNotifyEvent(ticketId: string, type: string) {
  const admin = createAdminClient();
  const { error } = await admin.from("events").insert({
    ticket_id: ticketId,
    type,
  });
  if (error) console.error("notify event insert failed", error);
}

async function loadTicket(ticketId: string): Promise<NotifyTicket | null> {
  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, guest_name, phone, status, queue_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (error || !ticket) {
    if (error) console.error(error);
    return null;
  }

  if (!isTicketStatus(ticket.status)) return null;

  const { data: queue, error: queueError } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  if (queueError || !queue) {
    if (queueError) console.error(queueError);
    return null;
  }

  const { data: business, error: businessError } = await admin
    .from("businesses")
    .select("name, slug, type, language")
    .eq("id", queue.business_id)
    .maybeSingle();

  if (businessError || !business) {
    if (businessError) console.error(businessError);
    return null;
  }

  return {
    id: ticket.id,
    guestName: ticket.guest_name,
    phone: ticket.phone,
    status: ticket.status,
    businessName: business.name,
    businessType: business.type,
    businessLanguage: business.language,
    slug: business.slug,
  };
}

async function loadChannels(ticketId: string): Promise<NotifyChannelRow[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("notify_channels")
    .select("id, ticket_id, kind, endpoint, created_at")
    .eq("ticket_id", ticketId);

  if (error) {
    console.error(error);
    return [];
  }

  return (data ?? []) as NotifyChannelRow[];
}

async function dispatchChannel(ticket: NotifyTicket, channel: NotifyChannelRow) {
  if (channel.kind === "sms" && !(await sms.shouldDispatchSms(ticket.id))) {
    return;
  }

  const sender = senders[channel.kind];
  try {
    await sender.send(ticket, channel);
    await recordNotifyEvent(ticket.id, eventType(channel.kind, "sent"));
  } catch (error) {
    console.error(`notify ${channel.kind} failed`, error);
    await recordNotifyEvent(ticket.id, eventType(channel.kind, "failed"));
  }
}

/** Fan out to every channel on the ticket. Failures are logged as events only. */
export async function dispatchNotify(ticketId: string): Promise<void> {
  const [ticket, channels] = await Promise.all([loadTicket(ticketId), loadChannels(ticketId)]);
  if (!ticket) {
    console.error("dispatchNotify: ticket not found", ticketId);
    return;
  }
  if (channels.length === 0) return;

  await Promise.allSettled(channels.map((channel) => dispatchChannel(ticket, channel)));
}