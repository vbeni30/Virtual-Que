import "server-only";

import { getTranslations } from "next-intl/server";

import { getMyTicket } from "@/lib/actions/queue";
import type { NotifyKind } from "@/lib/notify/types";
import { isSlug, isUuid, minutesWaited } from "@/lib/queue";
import type { TicketStatus } from "@/lib/queue";
import { createClient } from "@/lib/supabase/server";

export type OpenQueue = {
  id: string;
  name: string;
};

export type Place = {
  businessName: string;
  slug: string;
  businessType: string;
  language: string | null;
  isOpen: boolean;
  avgServiceMinutes: number;
  queues: OpenQueue[];
};

export type GuestTicket = {
  guestName: string;
  partySize: number;
  status: TicketStatus;
  position: number;
  avgServiceMinutes: number;
  estimatedWaitMinutes: number;
  businessName: string;
  businessType: string;
  queueName: string;
  queueId: string;
  secretToken: string;
};

export type HostTicket = {
  id: string;
  guestName: string;
  partySize: number;
  status: Extract<TicketStatus, "waiting" | "notified">;
  minutesWaited: number;
  queueName: string;
  onMyWay: boolean;
  notifyChannels: NotifyKind[];
};

export type HostLine = {
  id: string;
  name: string;
  isOpen: boolean;
  sortOrder: number;
  waiting: number;
};

export type HostPerson = {
  userId: string;
  email: string;
  role: "owner" | "host";
};

export type HostInvite = {
  id: string;
  email: string;
  expiresAt: string;
  expired: boolean;
};

export type HostDesk = {
  businessId: string;
  role: "owner" | "host";
  currentUserId: string;
  businessName: string;
  slug: string;
  queueIds: string[];
  lines: HostLine[];
  people: HostPerson[];
  invites: HostInvite[];
  guestsWaiting: number;
  averageWaitTodayMinutes: number | null;
  tickets: HostTicket[];
};

export async function getPlace(slug: string): Promise<Place | null> {
  if (!isSlug(slug)) return null;

  const supabase = await createClient();
  const { data: business, error } = await supabase
    .from("businesses")
    .select("id, name, slug, avg_service_minutes, type, language")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!business) return null;

  const { data: queues, error: queueError } = await supabase
    .from("queues")
    .select("id, name, is_open")
    .eq("business_id", business.id)
    .eq("is_open", true)
    .order("sort_order")
    .order("created_at");

  if (queueError) throw new Error(queueError.message);

  const open = (queues ?? []).map((queue) => ({ id: queue.id, name: queue.name }));

  return {
    businessName: business.name,
    slug: business.slug,
    businessType: business.type,
    language: business.language,
    isOpen: open.length > 0,
    avgServiceMinutes: business.avg_service_minutes,
    queues: open,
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
    businessType: result.data.businessType,
    queueName: result.data.queueName,
    queueId: result.data.queueId,
    secretToken: result.data.secretToken,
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
    .select("business_id, role")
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
    .select("id, business_id, name, is_open, sort_order")
    .in("business_id", businessIds)
    .order("sort_order")
    .order("created_at");

  if (queueError) throw new Error(queueError.message);

  const queueIds = (queues ?? []).map((queue) => queue.id);
  const tickets = queueIds.length ? await loadActiveTickets(queueIds) : [];
  const ticketIds = tickets.map((ticket) => ticket.id);
  const [onMyWay, notifyChannels] = await Promise.all([
    loadOnMyWayTicketIds(ticketIds),
    loadNotifyChannelKinds(ticketIds),
  ]);

  return Promise.all(
    (businesses ?? []).map(async (business) => {
      const businessQueues = (queues ?? []).filter((queue) => queue.business_id === business.id);
      const businessQueueIds = businessQueues.map((queue) => queue.id);
      const businessTickets = tickets.filter((ticket) =>
        businessQueueIds.includes(ticket.queue_id),
      );
      const lines = businessQueues.map((queue) => ({
        id: queue.id,
        name: queue.name,
        isOpen: queue.is_open,
        sortOrder: queue.sort_order,
        waiting: businessTickets.filter(
          (ticket) => ticket.queue_id === queue.id && ticket.status === "waiting",
        ).length,
      }));
      const role = memberships.find((membership) => membership.business_id === business.id)?.role;
      const isOwner = role === "owner";

      return {
        businessId: business.id,
        role: isOwner ? "owner" : "host",
        currentUserId: user.id,
        businessName: business.name,
        slug: business.slug,
        queueIds: businessQueueIds,
        lines,
        people: [],
        invites: [],
        guestsWaiting: businessTickets.filter((ticket) => ticket.status === "waiting").length,
        averageWaitTodayMinutes: await averageWaitToday(businessQueueIds),
        tickets: businessTickets.map((ticket) => ({
          id: ticket.id,
          guestName: ticket.guest_name,
          partySize: ticket.party_size,
          status: ticket.status,
          minutesWaited: minutesWaited(ticket.created_at),
          queueName: lines.find((line) => line.id === ticket.queue_id)?.name ?? "",
          onMyWay: onMyWay.has(ticket.id),
          notifyChannels: [...(notifyChannels.get(ticket.id) ?? [])],
        })),
      };
    }),
  );
}

export async function loadStaff(businessId: string) {
  const t = await getTranslations("staff");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_business_staff", {
    p_business_id: businessId,
  });
  if (error) throw new Error(error.message);

  return (data ?? []).flatMap((person) => {
    if (person.role !== "owner" && person.role !== "host") return [];
    const role: "owner" | "host" = person.role === "owner" ? "owner" : "host";
    return [
      {
        userId: person.user_id,
        email: person.email ?? t("noEmail"),
        role,
      },
    ];
  });
}

export async function loadInvites(businessId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invites")
    .select("id, email, expires_at")
    .eq("business_id", businessId)
    .is("accepted_at", null)
    .order("expires_at");

  if (error) throw new Error(error.message);

  return (data ?? []).map((invite) => ({
    id: invite.id,
    email: invite.email,
    expiresAt: invite.expires_at,
    expired: new Date(invite.expires_at).getTime() <= Date.now(),
  }));
}

export async function loadQueueLines(businessId: string): Promise<HostLine[]> {
  const supabase = await createClient();
  const { data: queues, error } = await supabase
    .from("queues")
    .select("id, name, is_open, sort_order")
    .eq("business_id", businessId)
    .order("sort_order")
    .order("created_at");

  if (error) throw new Error(error.message);
  const queueIds = (queues ?? []).map((queue) => queue.id);
  const tickets = queueIds.length ? await loadActiveTickets(queueIds) : [];

  return (queues ?? []).map((queue) => ({
    id: queue.id,
    name: queue.name,
    isOpen: queue.is_open,
    sortOrder: queue.sort_order,
    waiting: tickets.filter(
      (ticket) => ticket.queue_id === queue.id && ticket.status === "waiting",
    ).length,
  }));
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

async function loadNotifyChannelKinds(ticketIds: string[]) {
  const kinds = new Map<string, NotifyKind[]>();

  if (!ticketIds.length) return kinds;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notify_channels")
    .select("ticket_id, kind")
    .in("ticket_id", ticketIds);

  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const kind = row.kind as NotifyKind;
    if (kind !== "push" && kind !== "telegram" && kind !== "sms") continue;
    const list = kinds.get(row.ticket_id) ?? [];
    if (!list.includes(kind)) list.push(kind);
    kinds.set(row.ticket_id, list);
  }

  return kinds;
}

async function loadOnMyWayTicketIds(ticketIds: string[]) {
  if (!ticketIds.length) return new Set<string>();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select("ticket_id")
    .eq("type", "on_my_way")
    .in("ticket_id", ticketIds);

  if (error) throw new Error(error.message);

  return new Set((data ?? []).map((row) => row.ticket_id));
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
