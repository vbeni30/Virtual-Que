"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";

import type { RealtimeChannel } from "@supabase/supabase-js";

import { Button } from "@/components/ui/button";
import { TicketNotifyChannels } from "@/components/ticket-notify-channels";
import { StatusBadge } from "@/components/ui/status-badge";
import { markNoShow, markSeated, notifyGuest } from "@/lib/actions/queue";
import type { ActionResult } from "@/lib/actions/types";
import type { HostDesk, HostTicket } from "@/lib/data";
import type { AppLocale } from "@/i18n/config";
import { formatWaitMinutes } from "@/lib/format";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { isUuid } from "@/lib/queue";
import { createClient } from "@/lib/supabase/client";

export function QueueBoard({ desks }: { desks: HostDesk[] }) {
  const t = useTranslations("host");
  const locale = useLocale() as AppLocale;
  const errorMessage = useActionErrorMessage();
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
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "events" },
            refresh,
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "notify_channels" },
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
    if (!result.ok) setError(errorMessage(result));
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-col gap-12">
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      {desks.map((desk) => (
        <section key={desk.slug} className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="text-28 font-medium">{desk.businessName}</h1>
              <a className="mt-2 inline-block text-16 text-ink/70 underline" href={`/q/${desk.slug}`}>
                {t("guestLink")}
              </a>
            </div>
            <div className="flex gap-3">
              <Counter label={t("waiting")} value={String(desk.guestsWaiting)} />
              <Counter
                label={t("averageWaitToday")}
                value={
                  desk.averageWaitTodayMinutes == null
                    ? t("noAverage")
                    : t("waitedMinutes", {
                        minutes: formatWaitMinutes(locale, desk.averageWaitTodayMinutes),
                      })
                }
              />
            </div>
          </div>
          {desk.tickets.length === 0 ? (
            <p className="border-t border-line py-8 text-16 text-ink/70">{t("noOneWaiting")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line text-14 text-ink/70">
                    <th className="px-4 py-3 font-medium">{t("name")}</th>
                    <th className="px-4 py-3 font-medium">{t("line")}</th>
                    <th className="px-4 py-3 font-medium">{t("party")}</th>
                    <th className="px-4 py-3 font-medium">{t("waited")}</th>
                    <th className="px-4 py-3 font-medium">{t("alerts")}</th>
                    <th className="px-4 font-medium">
                      <span className="sr-only">{t("actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {desk.tickets.map((ticket) => (
                    <TicketRow
                      key={ticket.id}
                      ticket={ticket}
                      locale={locale}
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
    <div className="min-w-36">
      <p className="text-14 text-ink/70">{label}</p>
      <p className="mt-1 text-28 font-medium">{value}</p>
    </div>
  );
}

function TicketRow({
  ticket,
  locale,
  pending,
  onNotify,
  onSeat,
  onNoShow,
}: {
  ticket: HostTicket;
  locale: AppLocale;
  pending: boolean;
  onNotify: () => void;
  onSeat: () => void;
  onNoShow: () => void;
}) {
  const t = useTranslations("host");

  return (
    <tr className="border-b border-line text-16">
      <td className="rounded-none px-4 py-4 font-medium">
        {ticket.guestName}
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <StatusBadge status={ticket.status} />
          {ticket.onMyWay && ticket.status === "notified" ? (
            <span className="text-14 font-medium text-ready">{t("onMyWay")}</span>
          ) : null}
        </span>
      </td>
      <td className="rounded-none px-4 py-4">{ticket.queueName}</td>
      <td className="rounded-none px-4 py-4">{ticket.partySize}</td>
      <td className="rounded-none px-4 py-4">
        {t("waitedMinutes", { minutes: formatWaitMinutes(locale, ticket.minutesWaited) })}
      </td>
      <td className="rounded-none px-4 py-4">
        <TicketNotifyChannels channels={ticket.notifyChannels} />
      </td>
      <td className="rounded-none px-4 py-3">
        <div className="flex justify-end gap-2">
          <Button variant="primary" width="fit" className="min-w-28" onClick={onNotify} disabled={pending}>
            {t("notify")}
          </Button>
          <Button variant="secondary" width="fit" className="min-w-28" onClick={onSeat} disabled={pending}>
            {t("seated")}
          </Button>
          <Button variant="danger" width="fit" className="min-w-28" onClick={onNoShow} disabled={pending}>
            {t("noShow")}
          </Button>
        </div>
      </td>
    </tr>
  );
}