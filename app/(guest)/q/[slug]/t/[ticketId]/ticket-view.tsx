"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { leaveQueue } from "@/lib/actions/queue";
import type { GuestTicket } from "@/lib/data";
import { storageKey } from "@/lib/queue";

export function TicketView({
  slug,
  ticketId,
  ticket,
}: {
  slug: string;
  ticketId: string;
  ticket: GuestTicket;
}) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();

  useEffect(() => {
    if (ticket.status === "waiting" || ticket.status === "notified") {
      window.localStorage.setItem(storageKey(slug), ticketId);
      return;
    }
    window.localStorage.removeItem(storageKey(slug));
  }, [slug, ticket.status, ticketId]);

  useEffect(() => {
    document.title =
      ticket.status === "notified"
        ? "Your table is ready · Virtual Queue"
        : "Your place in line · Virtual Queue";
  }, [ticket.status]);

  function refresh() {
    setError(null);
    startTransition(() => router.refresh());
  }

  async function leave() {
    setLeaving(true);
    setError(null);
    const result = await leaveQueue(ticketId);
    if (!result.ok) {
      setLeaving(false);
      setError(result.error);
      return;
    }
    window.localStorage.removeItem(storageKey(slug));
    startTransition(() => router.refresh());
  }

  if (ticket.status === "notified") {
    return (
      <section className="fixed inset-0 z-20 flex flex-col bg-pine px-5 py-8 text-paper">
        <p className="text-base font-medium text-paper/80">{ticket.businessName}</p>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">
            Your table is ready
          </h1>
          <p className="mt-5 text-2xl">{ticket.guestName}</p>
        </div>
        <TicketActions
          refreshing={refreshing}
          leaving={leaving}
          error={error}
          onRefresh={refresh}
          onLeave={leave}
          tone="inverse"
        />
      </section>
    );
  }

  if (ticket.status !== "waiting") {
    return (
      <section className="flex flex-1 flex-col">
        <p className="text-base font-medium text-muted">{ticket.businessName}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          {endTitle(ticket.status)}
        </h1>
        <p className="mt-3 text-lg leading-7 text-muted">{endCopy(ticket.status)}</p>
        <button
          type="button"
          className="mt-8 inline-flex h-14 w-full items-center justify-center rounded-full bg-ink px-5 text-base font-medium text-paper"
          onClick={() => {
            window.localStorage.removeItem(storageKey(slug));
            router.push(`/q/${slug}`);
          }}
        >
          Join again
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col" aria-live="polite">
      <p className="text-base font-medium text-muted">{ticket.businessName}</p>
      <p className="mt-8 text-sm uppercase tracking-[0.18em] text-muted">Your place</p>
      <p className="mt-2 text-8xl font-semibold leading-none tracking-tight">
        {ticket.position}
      </p>
      <p className="mt-5 text-2xl font-medium">About {ticket.estimatedWaitMinutes} min</p>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{ticket.guestName}</h1>
      <p className="mt-2 text-lg text-muted">Party of {ticket.partySize}</p>
      <div className="mt-auto pt-10">
        <TicketActions
          refreshing={refreshing}
          leaving={leaving}
          error={error}
          onRefresh={refresh}
          onLeave={leave}
        />
      </div>
    </section>
  );
}

function TicketActions({
  refreshing,
  leaving,
  error,
  onRefresh,
  onLeave,
  tone = "default",
}: {
  refreshing: boolean;
  leaving: boolean;
  error: string | null;
  onRefresh: () => void;
  onLeave: () => void;
  tone?: "default" | "inverse";
}) {
  const busy = refreshing || leaving;
  const inverse = tone === "inverse";

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p className={inverse ? "text-base text-paper" : "text-base text-pine-deep"} role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onRefresh}
        disabled={busy}
        className={
          inverse
            ? "inline-flex h-14 w-full items-center justify-center rounded-full bg-paper text-base font-medium text-pine-deep disabled:opacity-50"
            : "inline-flex h-14 w-full items-center justify-center rounded-full bg-ink text-base font-medium text-paper disabled:opacity-50"
        }
      >
        {refreshing ? "Refreshing…" : "Refresh"}
      </button>
      <button
        type="button"
        onClick={onLeave}
        disabled={busy}
        className={
          inverse
            ? "inline-flex h-14 w-full items-center justify-center rounded-full border border-paper text-base font-medium text-paper disabled:opacity-50"
            : "inline-flex h-14 w-full items-center justify-center rounded-full border border-line bg-card text-base font-medium disabled:opacity-50"
        }
      >
        {leaving ? "Leaving…" : "Leave the line"}
      </button>
    </div>
  );
}

function endTitle(status: GuestTicket["status"]) {
  if (status === "seated") return "You are all set";
  if (status === "no_show") return "We missed you";
  return "You left the line";
}

function endCopy(status: GuestTicket["status"]) {
  if (status === "seated") return "Enjoy. Your place has been cleared.";
  if (status === "no_show") return "Your place was released.";
  return "Join again whenever you are ready.";
}
