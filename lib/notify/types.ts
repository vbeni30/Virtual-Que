import type { TicketStatus } from "@/lib/supabase/database.types";

export type NotifyKind = "push" | "telegram" | "sms";

export type NotifyChannelRow = {
  id: string;
  ticket_id: string;
  kind: NotifyKind;
  endpoint: unknown;
  created_at: string;
};

export type NotifyTicket = {
  id: string;
  guestName: string;
  businessName: string;
  businessType: string;
  businessLanguage: string;
  slug: string;
  status: TicketStatus;
  phone: string | null;
};

export type NotifyChannelSender = {
  send(ticket: NotifyTicket, channel: NotifyChannelRow): Promise<void>;
};