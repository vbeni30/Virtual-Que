import "server-only";

import webpush from "web-push";

import am from "@/messages/am.json";
import en from "@/messages/en.json";
import type { NotifyChannelRow, NotifyTicket } from "@/lib/notify/types";
import { businessLanguageToLocale } from "@/lib/locale";
import { createAdminClient } from "@/lib/supabase/admin";
import { isTurnVenue } from "@/lib/venue-copy";

let vapidReady = false;

function ensureVapid() {
  if (vapidReady) return;

  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    throw new Error("VAPID keys are not configured");
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidReady = true;
}

function pushCopy(ticket: NotifyTicket) {
  const locale = businessLanguageToLocale(ticket.businessLanguage);
  const guest = locale === "am" ? am.guest : en.guest;
  const title = isTurnVenue(ticket.businessType) ? guest.readyTurn : guest.readyTable;
  const body = ticket.businessName;
  return { title, body };
}

function isPushSubscription(value: unknown): value is webpush.PushSubscription {
  if (!value || typeof value !== "object") return false;
  const candidate = value as webpush.PushSubscription;
  return typeof candidate.endpoint === "string" && Boolean(candidate.keys);
}

export async function send(ticket: NotifyTicket, channel: NotifyChannelRow): Promise<void> {
  ensureVapid();

  if (!isPushSubscription(channel.endpoint)) {
    throw new Error("Invalid push subscription on channel");
  }

  const { title, body } = pushCopy(ticket);
  const url = `/q/${ticket.slug}/t/${ticket.id}`;
  const payload = JSON.stringify({
    title,
    body,
    ticketId: ticket.id,
    url,
  });

  try {
    await webpush.sendNotification(channel.endpoint, payload);
  } catch (error) {
    const statusCode =
      error && typeof error === "object" && "statusCode" in error
        ? Number((error as { statusCode: number }).statusCode)
        : null;

    if (statusCode === 404 || statusCode === 410) {
      const admin = createAdminClient();
      await admin.from("notify_channels").delete().eq("id", channel.id);
    }

    throw error;
  }
}