import type { TicketStatus } from "@/lib/supabase/database.types";

export type { TicketStatus };

const TOKEN_LEGACY = /^[0-9a-f]{48}$/;
const SECRET_TOKEN = /^[0-9a-f]{32}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSecretToken(value: string) {
  return SECRET_TOKEN.test(value);
}

export function isTicketToken(value: string) {
  return isSecretToken(value) || TOKEN_LEGACY.test(value);
}

export function isSlug(value: string) {
  return value.length <= 80 && SLUG.test(value);
}

export function isUuid(value: string) {
  return UUID.test(value);
}

export function storageKey(slug: string) {
  return `vq:${slug}`;
}

export function partiesAhead(position: number) {
  return Math.max(0, position - 1);
}

export function waitMinutes(position: number, avgServiceMinutes: number) {
  return partiesAhead(position) * avgServiceMinutes;
}

export function minutesWaited(createdAt: string, now = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60000));
}

export function waitingLabel(createdAt: string, now = Date.now()) {
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(createdAt).getTime()) / 60000),
  );

  if (minutes < 1) return "Just joined";
  if (minutes === 1) return "Waiting 1 min";
  return `Waiting ${minutes} min`;
}

export function readableQueueError(message: string) {
  if (message.includes("name_required")) return "Enter your name.";
  if (message.includes("party_size")) return "Party size has to be from 1 to 10.";
  if (message.includes("queue_closed")) return "This queue is closed.";
  if (message.includes("not_allowed")) return "You cannot change that ticket.";
  if (message.includes("bad_transition")) return "That ticket was already updated.";
  return "Something went wrong. Try again.";
}

export function isTicketStatus(value: unknown): value is TicketStatus {
  return (
    value === "waiting" ||
    value === "notified" ||
    value === "seated" ||
    value === "no_show" ||
    value === "left"
  );
}
