"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { markNoShow, markSeated, notifyGuest } from "@/lib/actions/queue";
import type { ActionResult } from "@/lib/actions/types";
import type { HostDesk } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";

export function QueueBoard({ desks }: { desks: HostDesk[] }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channels: ReturnType<typeof supabase.channel>[] = [];
    const queueIds = desks.flatMap((desk) => desk.queues.map((queue) => queue.id));

    const connect = async () => {
      await supabase.auth.getSession();
      if (cancelled) return;

      channels.push(
        supabase
          .channel("host-tickets")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "tickets" },
            () => {
              startTransition(() => router.refresh());
            },
          )
          .subscribe((status) => {
            if (!cancelled) setLive(status === "SUBSCRIBED");
          }),
      );

      for (const queueId of queueIds) {
        channels.push(
          supabase
            .channel(`queue:${queueId}`, { config: { private: false } })
            .on("broadcast", { event: "queue_changed" }, () => {
              startTransition(() => router.refresh());
            })
            .subscribe(),
        );
      }
    };

    void connect();

    return () => {
      cancelled = true;
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [desks, router]);

  async function run(
    ticketId: string,
    action: (
      id: string,
    ) => Promise<ActionResult<{ ticketId: string; status: string }>>,
  ) {
    setPendingId(ticketId);
    setError(null);
    const result = await action(ticketId);
    setPendingId(null);
    if (!result.ok) setError(result.error);
    startTransition(() => router.refresh());
  }

  if (desks.length === 0) {
    return (
      <p className="mt-8 leading-6 text-muted">
        This account is not on a queue team yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-muted">{live ? "Live" : "Connecting…"}</p>
      {error ? (
        <p className="text-sm text-pine-deep" role="alert">
          {error}
        </p>
      ) : null}
      {desks.map((desk) => (
        <section key={desk.slug} className="flex flex-col gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{desk.businessName}</h1>
            <a className="mt-1 inline-block text-sm text-muted underline-offset-4 hover:underline" href={`/q/${desk.slug}`}>
              Guest link
            </a>
          </div>
          {desk.queues.map((queue) => (
            <div key={queue.id} className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-sm">
                <h2 className="font-medium">{queue.name}</h2>
                <span className="text-muted">{queue.isOpen ? "Open" : "Closed"}</span>
              </div>
              {queue.tickets.length === 0 ? (
                <p className="rounded-3xl border border-dashed border-line px-4 py-6 text-sm text-muted">
                  No one is waiting.
                </p>
              ) : (
                queue.tickets.map((ticket) => (
                  <article
                    key={ticket.id}
                    className="rounded-3xl border border-line bg-card p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-semibold">
                          {ticket.position}. {ticket.guestName}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          Party of {ticket.partySize} · {ticket.waitingLabel}
                        </p>
                      </div>
                      <span className="text-sm text-muted">
                        {ticket.status === "notified" ? "Called" : "Waiting"}
                      </span>
                    </div>
                    <div className="mt-4 flex gap-2">
                      {ticket.status === "waiting" ? (
                        <button
                          type="button"
                          disabled={pendingId === ticket.id}
                          onClick={() => run(ticket.id, notifyGuest)}
                          className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-paper disabled:opacity-50"
                        >
                          Notify
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={pendingId === ticket.id}
                          onClick={() => run(ticket.id, markSeated)}
                          className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-pine px-4 text-sm font-medium text-paper disabled:opacity-50"
                        >
                          Seated
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={pendingId === ticket.id}
                        onClick={() => run(ticket.id, markNoShow)}
                        className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-medium disabled:opacity-50"
                      >
                        No-show
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
