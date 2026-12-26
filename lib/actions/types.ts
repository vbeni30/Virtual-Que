import type { TicketStatus } from "@/lib/supabase/database.types";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string; errorValues?: Record<string, string | number> };

export type MyTicket = {
  id: string;
  queueId: string;
  guestName: string;
  partySize: number;
  phone: string | null;
  status: TicketStatus;
  createdAt: string;
  notifiedAt: string | null;
  doneAt: string | null;
  position: number;
  estimatedWaitMinutes: number;
  avgServiceMinutes: number;
  businessName: string;
  businessType: string;
  queueName: string;
  slug: string;
  secretToken: string;
};
