import "server-only";

import { isSecretToken, isTicketStatus } from "@/lib/queue";
import { sendTelegramMessage, answerCallbackQuery } from "@/lib/telegram/client";
import {
  telegramStartFinished,
  telegramStartInvalid,
  telegramStartWelcome,
  telegramOnMyWayButton,
} from "@/lib/telegram/copy";
import { createAdminClient } from "@/lib/supabase/admin";

function parseStartToken(text: string) {
  const match = text.trim().match(/^\/start(?:@[\w_]+)?\s+([0-9a-f]{32})$/i);
  return match?.[1]?.toLowerCase() ?? null;
}

async function loadTicketByToken(token: string) {
  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, status, queue_id")
    .eq("secret_token", token)
    .maybeSingle();

  if (error) {
    console.error(error);
    return null;
  }

  return ticket;
}

async function businessForQueue(queueId: string) {
  const admin = createAdminClient();
  const { data: queue } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", queueId)
    .maybeSingle();

  if (!queue) return null;

  const { data: business } = await admin
    .from("businesses")
    .select("name, language")
    .eq("id", queue.business_id)
    .maybeSingle();

  return business;
}

export async function handleTelegramStart(chatId: number, text: string) {
  const token = parseStartToken(text);
  const language = "en";

  if (!token || !isSecretToken(token)) {
    await sendTelegramMessage(chatId, telegramStartInvalid(language));
    return;
  }

  const ticket = await loadTicketByToken(token);
  if (!ticket) {
    await sendTelegramMessage(chatId, telegramStartInvalid(language));
    return;
  }

  const business = await businessForQueue(ticket.queue_id);
  const lang = business?.language ?? "en";

  if (
    !isTicketStatus(ticket.status) ||
    (ticket.status !== "waiting" && ticket.status !== "notified")
  ) {
    await sendTelegramMessage(chatId, telegramStartFinished(lang));
    return;
  }

  const admin = createAdminClient();
  const { data: position, error: positionError } = await admin.rpc("get_my_position", {
    ticket_id: ticket.id,
  });

  if (positionError || position == null) {
    console.error(positionError);
    await sendTelegramMessage(chatId, telegramStartInvalid(lang));
    return;
  }

  const { error: upsertError } = await admin.from("notify_channels").upsert(
    {
      ticket_id: ticket.id,
      kind: "telegram",
      endpoint: { chat_id: chatId },
    },
    { onConflict: "ticket_id,kind" },
  );

  if (upsertError) {
    console.error(upsertError);
    await sendTelegramMessage(chatId, telegramStartInvalid(lang));
    return;
  }

  await sendTelegramMessage(
    chatId,
    telegramStartWelcome(lang, business?.name ?? "Virtual Queue", position),
  );
}

export async function handleTelegramCallback(
  callbackQueryId: string,
  data: string,
  chatId: number | undefined,
) {
  if (!data.startsWith("on_my_way:")) {
    await answerCallbackQuery(callbackQueryId);
    return;
  }

  const ticketId = data.slice("on_my_way:".length);
  if (!chatId) {
    await answerCallbackQuery(callbackQueryId);
    return;
  }

  const admin = createAdminClient();
  const { data: channel } = await admin
    .from("notify_channels")
    .select("ticket_id, endpoint")
    .eq("ticket_id", ticketId)
    .eq("kind", "telegram")
    .maybeSingle();

  const endpoint = channel?.endpoint as { chat_id?: number } | null;
  if (!channel || endpoint?.chat_id !== chatId) {
    await answerCallbackQuery(callbackQueryId);
    return;
  }

  const { data: ticket } = await admin
    .from("tickets")
    .select("status, queue_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (!ticket || ticket.status !== "notified") {
    await answerCallbackQuery(callbackQueryId);
    return;
  }

  const business = await businessForQueue(ticket.queue_id);
  const lang = business?.language ?? "en";

  await admin.from("events").insert({ ticket_id: ticketId, type: "on_my_way" });
  await answerCallbackQuery(callbackQueryId, telegramOnMyWayButton(lang));
}