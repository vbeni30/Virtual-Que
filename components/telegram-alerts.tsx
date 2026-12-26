"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function TelegramAlerts({ ticketId, secretToken }: { ticketId: string; secretToken: string }) {
  const t = useTranslations("guest");
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
  const [connected, setConnected] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("notify_channels")
      .select("id")
      .eq("ticket_id", ticketId)
      .eq("kind", "telegram")
      .maybeSingle();

    setConnected(Boolean(data));
  }, [ticketId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channel = supabase
      .channel(`notify-telegram:${ticketId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notify_channels",
          filter: `ticket_id=eq.${ticketId}`,
        },
        () => {
          if (!cancelled) void refresh();
        },
      )
      .subscribe();

    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    const poll = window.setInterval(() => void refresh(), 4000);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [ticketId, refresh]);

  if (!botUsername) {
    return null;
  }

  if (connected === null) {
    return <p className="text-14 text-ink/70">{t("alertsChecking")}</p>;
  }

  if (connected) {
    return (
      <p className="text-14 font-medium text-ready" role="status">
        {t("telegramConnected")}
      </p>
    );
  }

  const startUrl = `https://t.me/${botUsername}?start=${secretToken}`;

  return (
    <a href={startUrl} target="_blank" rel="noopener noreferrer" className="block">
      <Button type="button" variant="secondary" className="w-full">
        {t("telegramNotify")}
      </Button>
    </a>
  );
}