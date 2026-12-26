"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { IosPushGuide } from "@/components/ios-push-guide";
import { Button } from "@/components/ui/button";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { savePushSubscription } from "@/lib/actions/notify-channels";
import { isIosBrowser, isStandaloneDisplay } from "@/lib/pwa/device";
import { urlBase64ToUint8Array } from "@/lib/push/url-base64";
import { createClient } from "@/lib/supabase/client";

type AlertState = "loading" | "unsupported" | "default" | "on" | "blocked" | "ios-install";

export function PushAlerts({
  ticketId,
  businessName,
}: {
  ticketId: string;
  businessName: string;
}) {
  const t = useTranslations("guest");
  const errorMessage = useActionErrorMessage();
  const [state, setState] = useState<AlertState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;

    const ios = isIosBrowser();
    const standalone = isStandaloneDisplay();

    if (ios && !standalone) {
      setState("ios-install");
      return;
    }

    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState(ios ? "ios-install" : "unsupported");
      return;
    }

    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }

    if (Notification.permission === "granted") {
      const supabase = createClient();
      const { data } = await supabase
        .from("notify_channels")
        .select("id")
        .eq("ticket_id", ticketId)
        .eq("kind", "push")
        .maybeSingle();

      if (data) {
        setState("on");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (existing) {
          const result = await savePushSubscription(ticketId, existing.toJSON());
          if (result.ok) {
            setState("on");
            return;
          }
        }
      } catch {
        // Fall through to default.
      }
    }

    setState("default");
  }, [ticketId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const onChange = () => void refresh();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [refresh]);

  async function turnOnAlerts() {
    setPending(true);
    setError(null);

    const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidPublic) {
      setError(t("alertsSetupMissing"));
      setPending(false);
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setState("blocked");
        setPending(false);
        return;
      }
      if (permission !== "granted") {
        setPending(false);
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublic),
        });
      }

      const result = await savePushSubscription(ticketId, subscription.toJSON());
      if (!result.ok) {
        setError(errorMessage(result));
        setPending(false);
        return;
      }

      setState("on");
    } catch (caught) {
      console.error(caught);
      setError(t("alertsEnableFailed"));
    } finally {
      setPending(false);
    }
  }

  if (state === "loading") {
    return <p className="text-14 text-ink/70">{t("alertsChecking")}</p>;
  }

  if (state === "ios-install") {
    return <IosPushGuide />;
  }

  if (state === "unsupported") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-14 text-ink/70">{t("alertsUnsupported")}</p>
        {isIosBrowser() ? <p className="text-14 text-ink/60">{t("iosTelegramHint")}</p> : null}
      </div>
    );
  }

  if (state === "blocked") {
    return (
      <div className="rounded-control border border-line bg-paper/80 p-4 text-14 leading-6 text-ink/70">
        <p className="font-medium text-ink">{t("alertsBlocked")}</p>
        <p className="mt-2">{t("alertsBlockedHelp")}</p>
        {isIosBrowser() ? <p className="mt-3 text-14 text-ink/60">{t("iosTelegramHint")}</p> : null}
      </div>
    );
  }

  if (state === "on") {
    return (
      <p className="text-14 font-medium text-ready" role="status">
        {t("alertsOn")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => void turnOnAlerts()}>
        {pending ? t("alertsEnabling") : t("alertsTurnOn")}
      </Button>
      {error ? (
        <p className="text-14 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <p className="text-14 text-ink/70">{t("alertsHint", { place: businessName })}</p>
      {isIosBrowser() ? <p className="text-14 text-ink/60">{t("iosTelegramHint")}</p> : null}
    </div>
  );
}