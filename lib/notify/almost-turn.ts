import "server-only";

import { sendTelegramMessage } from "@/lib/telegram/client";
import { telegramAlmostTurn } from "@/lib/telegram/copy";
import { createAdminClient } from "@/lib/supabase/admin";

const ALMOST_EVENT = "telegram_almost_sent";

async function hasAlmostEvent(ticketId: string) {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("ticket_id", ticketId)
    .eq("type", ALMOST_EVENT);

  if (error) {
    console.error(error);
    return true;
  }

  return (count ?? 0) > 0;
}

async function ticketContext(ticketId: string) {
  const admin = createAdminClient();
  const { data: ticket } = await admin
    .from("tickets")
    .select("id, status, queue_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (!ticket || ticket.status !== "waiting") return null;

  const { data: position } = await admin.rpc("get_my_position", { ticket_id: ticketId });
  if (position !== 2) return null;

  const { data: queue } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  const { data: business } = queue
    ? await admin
        .from("businesses")
        .select("name, language")
        .eq("id", queue.business_id)
        .maybeSingle()
    : { data: null };

  if (!business) return null;

  const { data: channel } = await admin
    .from("notify_channels")
    .select("id, endpoint")
    .eq("ticket_id", ticketId)
    .eq("kind", "telegram")
    .maybeSingle();

  const endpoint = channel?.endpoint as { chat_id?: number } | null;
  if (!channel || typeof endpoint?.chat_id !== "number") return null;

  return {
    ticketId,
    channelId: channel.id,
    chatId: endpoint.chat_id,
    businessName: business.name,
    language: business.language,
  };
}

async function notifyTicketAlmost(ticketId: string) {
  if (await hasAlmostEvent(ticketId)) return;

  const ctx = await ticketContext(ticketId);
  if (!ctx) return;

  try {
    await sendTelegramMessage(
      ctx.chatId,
      telegramAlmostTurn(ctx.language, ctx.businessName),
    );
    const admin = createAdminClient();
    await admin.from("events").insert({ ticket_id: ctx.ticketId, type: ALMOST_EVENT });
  } catch (error) {
    console.error("telegram almost turn failed", error);
    const admin = createAdminClient();
    await admin.from("events").insert({ ticket_id: ctx.ticketId, type: "telegram_failed" });
  }
}

/** Tell guests in position 2 (via Telegram) to head back. */
export async function notifyQueueAlmostTurn(queueId: string) {
  const admin = createAdminClient();
  const { data: tickets, error } = await admin
    .from("tickets")
    .select("id")
    .eq("queue_id", queueId)
    .eq("status", "waiting");

  if (error) {
    console.error(error);
    return;
  }

  await Promise.allSettled((tickets ?? []).map((row) => notifyTicketAlmost(row.id)));
}