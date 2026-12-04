"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import type { RealtimeChannel } from "@supabase/supabase-js";

import { markNoShow, markSeated, notifyGuest } from "@/lib/actions/queue";
import type { ActionResult } from "@/lib/actions/types";
import type { HostDesk, HostTicket } from "@/lib/data";
import { isUuid } from "@/lib/queue";
import { createClient } from "@/lib/supabase/client";

export function QueueBoard({ desks }: { desks: HostDesk[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const queueKey = desks
    .flatMap((desk) => desk.queueIds)
    .filter((id, index, ids) => isUuid(id) && ids.indexOf(id) === index)
    .sort()
    .join(",");

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channels: RealtimeChannel[] = [];
    const refresh = () => startTransition(() => router.refresh());

    void (async () => {
      await supabase.auth.getSession();
      if (cancelled) return;

      channels.push(
        supabase
          .channel("host-tickets")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "tickets" },
            refresh,
          )
          .subscribe(),
      );

      for (const queueId of queueKey.split(",").filter(Boolean)) {
        channels.push(
          supabase
            .channel(`queue:${queueId}`)
            .on("broadcast", { event: "queue_changed" }, refresh)
            .subscribe(),
        );
      }
    })();

    return () => {
      cancelled = true;
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [router, queueKey]);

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

  return (
    <div className="flex flex-col gap-12">
      {error ? (
        <p className="text-base text-pine-deep" role="alert">
          {error}
        </p>
      ) : null}
      {desks.map((desk) => (
        <section key={desk.slug} className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="text-4xl font-semibold tracking-tight">{desk.businessName}</h1>
              <a
                className="mt-2 inline-block text-base text-muted underline-offset-4 hover:underline"
                href={`/q/${desk.slug}`}
              >
                Guest link
              </a>
            </div>
            <div className="flex gap-3">
              <Counter label="Waiting" value={String(desk.guestsWaiting)} />
              <Counter
                label="Average wait today"
                value={
                  desk.averageWaitTodayMinutes == null
                    ? "—"
                    : `${desk.averageWaitTodayMinutes} min`
                }
              />
            </div>
          </div>
          {desk.tickets.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line px-6 py-10 text-lg text-muted">
              No one is waiting.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-y-3 text-left">
                <thead>
                  <tr className="text-sm text-muted">
                    <th className="px-4 font-medium">Name</th>
                    <th className="px-4 font-medium">Party</th>
                    <th className="px-4 font-medium">Waited</th>
                    <th className="px-4 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {desk.tickets.map((ticket) => (
                    <TicketRow
                      key={ticket.id}
                      ticket={ticket}
                      pending={pendingId === ticket.id}
                      onNotify={() => run(ticket.id, notifyGuest)}
                      onSeat={() => run(ticket.id, markSeated)}
                      onNoShow={() => run(ticket.id, markNoShow)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function Counter({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-36 rounded-3xl border border-line bg-card px-5 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function TicketRow({
  ticket,
  pending,
  onNotify,
  onSeat,
  onNoShow,
}: {
  ticket: HostTicket;
  pending: boolean;
  onNotify: () => void;
  onSeat: () => void;
  onNoShow: () => void;
}) {
  return (
    <tr className="bg-card text-base">
      <td className="rounded-l-2xl border-y border-l border-line px-4 py-4 font-semibold">
        {ticket.guestName}
        <span className="mt-1 block text-sm font-normal text-muted">
          {ticket.status === "notified" ? "Called" : "Waiting"}
        </span>
      </td>
      <td className="border-y border-line px-4 py-4">{ticket.partySize}</td>
      <td className="border-y border-line px-4 py-4">{ticket.minutesWaited} min</td>
      <td className="rounded-r-2xl border-y border-r border-line px-4 py-3">
        <div className="flex justify-end gap-2">
          <RowButton onClick={onNotify} disabled={pending}>
            Notify
          </RowButton>
          <RowButton onClick={onSeat} disabled={pending} tone="pine">
            Seated
          </RowButton>
          <RowButton onClick={onNoShow} disabled={pending} tone="quiet">
            No-show
          </RowButton>
        </div>
      </td>
    </tr>
  );
}

function RowButton({
  children,
  onClick,
  disabled,
  tone = "ink",
}: {
  children: string;
  onClick: () => void;
  disabled: boolean;
  tone?: "ink" | "pine" | "quiet";
}) {
  const toneClass =
    tone === "pine"
      ? "bg-pine text-paper"
      : tone === "quiet"
        ? "border border-line bg-card"
        : "bg-ink text-paper";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-12 min-w-24 items-center justify-center rounded-full px-4 text-sm font-medium disabled:opacity-50 ${toneClass}`}
    >
      {children}
    </button>
  );
}
