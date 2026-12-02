"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { GuestTicket } from "@/lib/data";
import {
  isTicketStatus,
  partiesAhead,
  storageKey,
  waitMinutes,
} from "@/lib/queue";
import { createClient } from "@/lib/supabase/client";

export function TicketView({
  slug,
  token,
  ticket,
}: {
  slug: string;
  token: string;
  ticket: GuestTicket;
}) {
  const router = useRouter();
  const [live, setLive] = useState(ticket);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setLive(ticket);
  }, [ticket]);

  useEffect(() => {
    window.localStorage.setItem(storageKey(slug), token);
    document.title =
      live.status === "notified" ? "Your turn · Virtual Queue" : "Your place in line · Virtual Queue";
  }, [live.status, slug, token]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`ticket:${token}`, { config: { private: false } })
      .on("broadcast", { event: "ticket" }, (message) => {
        const update = readUpdate(message.payload);
        if (!update) return;
        setLive((current) => ({
          ...current,
          status: update.status,
          position: update.position,
        }));
      })
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [token]);

  if (live.status === "notified") {
    return (
      <section className="fixed inset-0 flex flex-col justify-between bg-pine-deep px-6 py-8 text-paper">
        <p className="text-sm font-medium text-paper/80">{live.businessName}</p>
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-paper/70">Your turn</p>
          <h1 className="mt-3 text-5xl font-semibold tracking-tight">{live.guestName}</h1>
          <p className="mt-4 text-lg leading-7 text-paper/90">
            Head to {live.queueName}. Party of {live.partySize}.
          </p>
        </div>
        <p className="text-sm text-paper/70" aria-live="assertive">
          {connected ? "Live" : "Connecting"}
        </p>
      </section>
    );
  }

  if (live.status !== "waiting") {
    return (
      <section className="flex flex-1 flex-col">
        <p className="text-sm font-medium text-muted">{live.businessName}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">
          {endTitle(live.status)}
        </h1>
        <p className="mt-3 leading-6 text-muted">{endCopy(live.status)}</p>
        <button
          type="button"
          className="mt-8 inline-flex h-12 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-paper"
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

  const ahead = partiesAhead(live.position);
  const minutes = waitMinutes(live.position, live.avgServiceMinutes);

  return (
    <section className="flex flex-1 flex-col" aria-live="polite">
      <p className="text-sm font-medium text-muted">
        {live.businessName} · {live.queueName}
      </p>
      <p className="mt-10 text-sm uppercase tracking-[0.18em] text-muted">
        {ahead === 0 ? "You are next" : "Your place"}
      </p>
      <p className="mt-2 text-7xl font-semibold tracking-tight">{live.position}</p>
      <h1 className="mt-4 text-2xl font-semibold">{live.guestName}</h1>
      <p className="mt-2 leading-6 text-muted">
        Party of {live.partySize}.{" "}
        {ahead === 0
          ? "Stay nearby."
          : `${ahead} ${ahead === 1 ? "party" : "parties"} ahead, about ${minutes} min.`}
      </p>
      <p className="mt-auto pt-10 text-sm text-muted">
        {connected ? "This page updates on its own." : "Connecting…"}
      </p>
    </section>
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

function readUpdate(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const body =
    record.payload && typeof record.payload === "object"
      ? (record.payload as Record<string, unknown>)
      : record;
  const position = Number(body.position);
  if (!isTicketStatus(body.status) || !Number.isInteger(position) || position < 1) {
    return null;
  }
  return { status: body.status, position };
}
