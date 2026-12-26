"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { getMyTicket, leaveQueue } from "@/lib/actions/queue";
import { PushAlerts } from "@/components/push-alerts";
import { TelegramAlerts } from "@/components/telegram-alerts";
import { Button } from "@/components/ui/button";
import type { GuestTicket } from "@/lib/data";
import { formatPartySize, formatWaitMinutes } from "@/lib/format";
import type { AppLocale } from "@/i18n/config";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { isTicketStatus, isUuid, storageKey } from "@/lib/queue";
import type { TicketStatus } from "@/lib/queue";
import { createClient } from "@/lib/supabase/client";
import { isTurnVenue } from "@/lib/venue-copy";

export function TicketView({
  slug,
  ticketId,
  ticket,
  secretToken,
}: {
  slug: string;
  ticketId: string;
  ticket: GuestTicket;
  secretToken: string;
}) {
  const t = useTranslations("guest");
  const tApp = useTranslations("app");
  const locale = useLocale() as AppLocale;
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [live, setLive] = useState(ticket);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();
  const previousStatus = useRef(ticket.status);
  const queueId = ticket.queueId;
  const turnVenue = isTurnVenue(live.businessType);
  const readyHeadline = turnVenue ? t("readyTurn") : t("readyTable");

  const waitLabel = useMemo(
    () =>
      t("estimatedWait", {
        minutes: formatWaitMinutes(locale, live.estimatedWaitMinutes),
      }),
    [t, locale, live.estimatedWaitMinutes],
  );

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
        businessType: result.data.businessType,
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
    const turn = isTurnVenue(live.businessType);
    if (live.status === "notified") {
      document.title = `${turn ? t("metaReadyTurn") : t("metaReady")} · ${tApp("productName")}`;
      return;
    }
    document.title = `${t("metaWaiting")} · ${tApp("productName")}`;
  }, [live.status, live.businessType, t, tApp]);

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
      setError(errorMessage(result));
      return;
    }
    window.localStorage.removeItem(storageKey(slug));
    startTransition(() => router.refresh());
  }

  if (live.status === "notified") {
    return (
      <section className="fixed inset-0 z-20 flex flex-col bg-ready px-5 py-8 text-ink">
        <p className="text-16">{live.businessName}</p>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-48 font-medium">{readyHeadline}</h1>
          <p className="mt-4 text-20">{live.guestName}</p>
        </div>
        <TicketActions
          refreshing={refreshing}
          leaving={leaving}
          error={error}
          onRefresh={refresh}
          onLeave={leave}
        />
      </section>
    );
  }

  if (live.status !== "waiting") {
    return (
      <section className="flex flex-1 flex-col">
        <p className="text-16 text-ink/70">{live.businessName}</p>
        <h1 className="mt-3 text-28 font-medium">{endTitle(live.status, t)}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{endCopy(live.status, t)}</p>
        <Button
          className="mt-8"
          onClick={() => {
            window.localStorage.removeItem(storageKey(slug));
            router.push(`/q/${slug}`);
          }}
        >
          {t("joinAgain")}
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col" aria-live="polite">
      <p className="text-16 text-ink/70">{live.businessName}</p>
      <p className="mt-8 text-16 text-ink/70">{t("yourPlace")}</p>
      <p className="mt-2 text-96 font-medium text-wait">{live.position}</p>
      <p className="mt-5 text-20">{waitLabel}</p>
      <h1 className="mt-6 text-28 font-medium">{live.guestName}</h1>
      <p className="mt-2 text-16 text-ink/70">
        {t("partyOf", { size: formatPartySize(locale, live.partySize) })}
      </p>
      <div className="mt-8 flex flex-col gap-4">
        <TelegramAlerts ticketId={ticketId} secretToken={secretToken} />
        <PushAlerts ticketId={ticketId} businessName={live.businessName} />
      </div>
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
}: {
  refreshing: boolean;
  leaving: boolean;
  error: string | null;
  onRefresh: () => void;
  onLeave: () => void;
}) {
  const t = useTranslations("guest");
  const busy = refreshing || leaving;

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p className="bg-paper px-3 py-2 text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <Button variant="secondary" onClick={onRefresh} disabled={busy}>
        {refreshing ? t("refreshing") : t("refresh")}
      </Button>
      <Button variant="danger" onClick={onLeave} disabled={busy}>
        {leaving ? t("leaving") : t("leaveLine")}
      </Button>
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

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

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

function endTitle(status: GuestTicket["status"], t: (key: string) => string) {
  if (status === "seated") return t("endedSeatedTitle");
  if (status === "no_show") return t("endedNoShowTitle");
  return t("endedLeftTitle");
}

function endCopy(status: GuestTicket["status"], t: (key: string) => string) {
  if (status === "seated") return t("endedSeatedBody");
  if (status === "no_show") return t("endedNoShowBody");
  return t("endedLeftBody");
}