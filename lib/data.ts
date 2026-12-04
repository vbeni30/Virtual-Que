import "server-only";

import { getMyTicket } from "@/lib/actions/queue";
import { isSlug, isUuid, minutesWaited } from "@/lib/queue";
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
  minutesWaited: number;
};

export type HostDesk = {
  businessName: string;
  slug: string;
  queueIds: string[];
  guestsWaiting: number;
  averageWaitTodayMinutes: number | null;
  tickets: HostTicket[];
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
    .select("id, business_id")
    .in("business_id", businessIds)
    .order("created_at");

  if (queueError) throw new Error(queueError.message);

  const queueIds = (queues ?? []).map((queue) => queue.id);
  const tickets = queueIds.length ? await loadActiveTickets(queueIds) : [];

  return Promise.all(
    (businesses ?? []).map(async (business) => {
      const businessQueueIds = (queues ?? [])
        .filter((queue) => queue.business_id === business.id)
        .map((queue) => queue.id);
      const businessTickets = tickets.filter((ticket) =>
        businessQueueIds.includes(ticket.queue_id),
      );

      return {
        businessName: business.name,
        slug: business.slug,
        queueIds: businessQueueIds,
        guestsWaiting: businessTickets.filter((ticket) => ticket.status === "waiting")
          .length,
        averageWaitTodayMinutes: await averageWaitToday(businessQueueIds),
        tickets: businessTickets.map((ticket) => ({
          id: ticket.id,
          guestName: ticket.guest_name,
          partySize: ticket.party_size,
          status: ticket.status,
          minutesWaited: minutesWaited(ticket.created_at),
        })),
      };
    }),
  );
}

async function averageWaitToday(queueIds: string[]) {
  if (!queueIds.length) return null;

  const supabase = await createClient();
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from("tickets")
    .select("created_at, notified_at, done_at")
    .in("queue_id", queueIds)
    .gte("created_at", start.toISOString())
    .neq("status", "waiting");

  if (error) throw new Error(error.message);

  const samples = (data ?? []).flatMap((ticket) => {
    const endedAt = ticket.notified_at ?? ticket.done_at;
    if (!endedAt) return [];
    return [
      Math.max(
        0,
        (new Date(endedAt).getTime() - new Date(ticket.created_at).getTime()) / 60000,
      ),
    ];
  });

  if (!samples.length) return null;
  return Math.round(samples.reduce((sum, minutes) => sum + minutes, 0) / samples.length);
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
