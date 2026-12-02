import "server-only";

import { getMyTicket } from "@/lib/actions/queue";
import { isSlug, isUuid, waitingLabel } from "@/lib/queue";
import type { TicketStatus } from "@/lib/queue";
import { createClient } from "@/lib/supabase/server";

export type Place = {
  businessName: string;
  slug: string;
  queueName: string;
  isOpen: boolean;
  avgServiceMinutes: number;
};

export type GuestTicket = {
  guestName: string;
  partySize: number;
  status: TicketStatus;
  position: number;
  avgServiceMinutes: number;
  estimatedWaitMinutes: number;
  businessName: string;
  queueName: string;
  queueId: string;
};

export type HostTicket = {
  id: string;
  guestName: string;
  partySize: number;
  status: Extract<TicketStatus, "waiting" | "notified">;
  position: number;
  waitingLabel: string;
};

export type HostQueue = {
  id: string;
  name: string;
  isOpen: boolean;
  tickets: HostTicket[];
};

export type HostDesk = {
  businessName: string;
  slug: string;
  queues: HostQueue[];
};

export async function getPlace(slug: string): Promise<Place | null> {
  if (!isSlug(slug)) return null;

  const supabase = await createClient();
  const { data: business, error } = await supabase
    .from("businesses")
    .select("id, name, slug, avg_service_minutes")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!business) return null;

  const { data: queues, error: queueError } = await supabase
    .from("queues")
    .select("name, is_open")
    .eq("business_id", business.id)
    .order("created_at");

  if (queueError) throw new Error(queueError.message);

  const openQueue = queues?.find((queue) => queue.is_open);
  const queue = openQueue ?? queues?.[0];
  if (!queue) return null;

  return {
    businessName: business.name,
    slug: business.slug,
    queueName: queue.name,
    isOpen: queue.is_open,
    avgServiceMinutes: business.avg_service_minutes,
  };
}

export async function getGuestTicket(
  slug: string,
  ticketId: string,
): Promise<GuestTicket | null> {
  if (!isSlug(slug) || !isUuid(ticketId)) return null;

  const result = await getMyTicket(ticketId);
  if (!result.ok || result.data.slug !== slug) return null;

  return {
    guestName: result.data.guestName,
    partySize: result.data.partySize,
    status: result.data.status,
    position: result.data.position,
    avgServiceMinutes: result.data.avgServiceMinutes,
    estimatedWaitMinutes: result.data.estimatedWaitMinutes,
    businessName: result.data.businessName,
    queueName: result.data.queueName,
    queueId: result.data.queueId,
  };
}

export async function getHostDesks(): Promise<HostDesk[] | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: memberships, error } = await supabase
    .from("members")
    .select("business_id")
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  if (!memberships?.length) return [];

  const businessIds = memberships.map((membership) => membership.business_id);
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, slug")
    .in("id", businessIds);

  if (businessError) throw new Error(businessError.message);

  const { data: queues, error: queueError } = await supabase
    .from("queues")
    .select("id, business_id, name, is_open")
    .in("business_id", businessIds)
    .order("created_at");

  if (queueError) throw new Error(queueError.message);

  const queueIds = (queues ?? []).map((queue) => queue.id);
  const tickets = queueIds.length
    ? await loadActiveTickets(queueIds)
    : [];

  return (businesses ?? []).map((business) => ({
    businessName: business.name,
    slug: business.slug,
    queues: (queues ?? [])
      .filter((queue) => queue.business_id === business.id)
      .map((queue) => ({
        id: queue.id,
        name: queue.name,
        isOpen: queue.is_open,
        tickets: tickets
          .filter((ticket) => ticket.queue_id === queue.id)
          .map((ticket, index) => ({
            id: ticket.id,
            guestName: ticket.guest_name,
            partySize: ticket.party_size,
            status: ticket.status,
            position: index + 1,
            waitingLabel: waitingLabel(ticket.created_at),
          })),
      })),
  }));
}

async function loadActiveTickets(queueIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets")
    .select("id, queue_id, guest_name, party_size, status, created_at")
    .in("queue_id", queueIds)
    .in("status", ["waiting", "notified"])
    .order("created_at");

  if (error) throw new Error(error.message);

  return (data ?? []).flatMap((ticket) => {
    if (ticket.status !== "waiting" && ticket.status !== "notified") return [];
    return [{ ...ticket, status: ticket.status }];
  });
}
