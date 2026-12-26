import "server-only";

import { isSmsEnabled } from "@/lib/sms/config";
import { sendSms } from "@/lib/sms/send";
import { smsReadyText } from "@/lib/sms/notify-copy";
import { isEthiopianMobile } from "@/lib/sms/phone";
import type { NotifyChannelRow, NotifyTicket } from "@/lib/notify/types";
import { createAdminClient } from "@/lib/supabase/admin";

function phoneFromChannel(channel: NotifyChannelRow): string | null {
  const endpoint = channel.endpoint as { phone?: string } | null;
  const phone = endpoint?.phone;
  if (!phone || !isEthiopianMobile(phone)) return null;
  return phone;
}

export async function shouldDispatchSms(ticketId: string) {
  if (!isSmsEnabled()) return false;
  return !(await smsAlreadySent(ticketId));
}

async function smsAlreadySent(ticketId: string) {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("ticket_id", ticketId)
    .eq("type", "sms_sent");

  if (error) {
    console.error(error);
    return true;
  }

  return (count ?? 0) > 0;
}

export async function send(ticket: NotifyTicket, channel: NotifyChannelRow): Promise<void> {
  const to = phoneFromChannel(channel);
  if (!to) throw new Error("SMS channel missing valid phone");

  const text = smsReadyText(ticket.businessLanguage, ticket.businessType, ticket.businessName);
  await sendSms(to, text);
}