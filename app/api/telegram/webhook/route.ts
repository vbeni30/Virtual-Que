import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { handleTelegramCallback, handleTelegramStart } from "@/lib/telegram/webhook-handlers";

function secretMatches(header: string | null) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

type TelegramUpdate = {
  message?: {
    text?: string;
    chat?: { id?: number };
  };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { chat?: { id?: number } };
  };
};

export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  try {
    if (update.message?.text?.startsWith("/start") && update.message.chat?.id != null) {
      await handleTelegramStart(update.message.chat.id, update.message.text);
    }

    if (update.callback_query?.id && update.callback_query.data) {
      await handleTelegramCallback(
        update.callback_query.id,
        update.callback_query.data,
        update.callback_query.message?.chat?.id,
      );
    }
  } catch (error) {
    console.error("telegram webhook handler failed", error);
  }

  return NextResponse.json({ ok: true });
}