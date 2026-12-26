import "server-only";

import type { NotifyChannelRow, NotifyTicket } from "@/lib/notify/types";
import { sendTelegramMessage } from "@/lib/telegram/client";
import { telegramOnMyWayButton, telegramReadyText } from "@/lib/telegram/copy";

function chatId(channel: NotifyChannelRow): number | null {
  const endpoint = channel.endpoint as { chat_id?: number } | null;
  return typeof endpoint?.chat_id === "number" ? endpoint.chat_id : null;
}

export async function send(ticket: NotifyTicket, channel: NotifyChannelRow): Promise<void> {
  const chat = chatId(channel);
  if (chat == null) throw new Error("Telegram channel missing chat_id");

  const text = telegramReadyText(ticket.businessLanguage, ticket.businessType, ticket.businessName);
  const button = telegramOnMyWayButton(ticket.businessLanguage);

  await sendTelegramMessage(chat, text, {
    reply_markup: {
      inline_keyboard: [[{ text: button, callback_data: `on_my_way:${ticket.id}` }]],
    },
  });
}