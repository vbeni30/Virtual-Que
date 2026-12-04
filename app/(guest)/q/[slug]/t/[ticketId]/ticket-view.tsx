"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { getMyTicket, leaveQueue } from "@/lib/actions/queue";
import type { GuestTicket } from "@/lib/data";
import { isTicketStatus, isUuid, storageKey } from "@/lib/queue";
import type { TicketStatus } from "@/lib/queue";
import { createClient } from "@/lib/supabase/client";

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
  const [live, setLive] = useState(ticket);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();
  const previousStatus = useRef(ticket.status);
  const queueId = ticket.queueId;

  useEffect(() => {
    setLive(ticket);
  }, [ticket]);

  useEffect(() => {
    if (previousStatus.current !== "notified" && live.status === "notified") {
      announceReady();
    }
    previousStatus.current = live.status;
  }, [live.status]);

  useEffect(() => {
    if (!isUuid(ticketId) || !isUuid(queueId)) return;

    const supabase = createClient();
    let cancelled = false;
    const channels: RealtimeChannel[] = [];

    const applyStatus = (status: TicketStatus) => {
      setLive((current) =>
        current.status === status ? current : { ...current, status },
      );
    };

    const refreshPosition = async () => {
      const result = await getMyTicket(ticketId);
      if (cancelled || !result.ok || result.data.slug !== slug) return;
      setLive((current) => ({
        ...current,
        guestName: result.data.guestName,
        partySize: result.data.partySize,
        status: result.data.status,
        position: result.data.position,
        avgServiceMinutes: result.data.avgServiceMinutes,
        estimatedWaitMinutes: result.data.estimatedWaitMinutes,
        businessName: result.data.businessName,
        queueName: result.data.queueName,
        queueId: result.data.queueId,
      }));
    };

    void (async () => {
      await supabase.auth.getSession();
      if (cancelled) return;

      channels.push(
        supabase
          .channel(`ticket:${ticketId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "tickets",
              filter: `id=eq.${ticketId}`,
            },
            (payload) => {
              const next = payload.new;
              if (!next || typeof next !== "object" || !("status" in next)) return;
              if (!isTicketStatus(next.status)) return;
              applyStatus(next.status);
            },
          )
          .subscribe(),
      );

      channels.push(
        supabase
          .channel(`queue:${queueId}`)
          .on("broadcast", { event: "queue_changed" }, () => {
            void refreshPosition();
          })
          .subscribe(),
      );
    })();

    return () => {
      cancelled = true;
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [slug, ticketId, queueId]);

  useEffect(() => {
    if (live.status === "waiting" || live.status === "notified") {
      window.localStorage.setItem(storageKey(slug), ticketId);
      return;
    }
    window.localStorage.removeItem(storageKey(slug));
  }, [slug, live.status, ticketId]);

  useEffect(() => {
    document.title =
      live.status === "notified"
        ? "Your table is ready · Virtual Queue"
        : "Your place in line · Virtual Queue";
  }, [live.status]);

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

  if (live.status === "notified") {
    return (
      <section className="fixed inset-0 z-20 flex flex-col bg-pine px-5 py-8 text-paper">
        <p className="text-base font-medium text-paper/80">{live.businessName}</p>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">
            Your table is ready
          </h1>
          <p className="mt-5 text-2xl">{live.guestName}</p>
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

  if (live.status !== "waiting") {
    return (
      <section className="flex flex-1 flex-col">
        <p className="text-base font-medium text-muted">{live.businessName}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          {endTitle(live.status)}
        </h1>
        <p className="mt-3 text-lg leading-7 text-muted">{endCopy(live.status)}</p>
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
      <p className="text-base font-medium text-muted">{live.businessName}</p>
      <p className="mt-8 text-sm uppercase tracking-[0.18em] text-muted">Your place</p>
      <p className="mt-2 text-8xl font-semibold leading-none tracking-tight">
        {live.position}
      </p>
      <p className="mt-5 text-2xl font-medium">About {live.estimatedWaitMinutes} min</p>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{live.guestName}</h1>
      <p className="mt-2 text-lg text-muted">Party of {live.partySize}</p>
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

function announceReady() {
  try {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate([300, 100, 300]);
    }
  } catch {
    // Vibration is optional and some browsers reject the call.
  }

  try {
    const Ctx =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = "sine";
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
    tone.connect(gain);
    gain.connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.42);
    tone.onended = () => void ctx.close();
    void ctx.resume();
  } catch {
    // A browser can block the chime until the guest has tapped the page.
  }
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
