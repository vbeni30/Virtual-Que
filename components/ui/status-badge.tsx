"use client";

import { useTranslations } from "next-intl";

import type { TicketStatus } from "@/lib/queue";

const tone: Record<TicketStatus, string> = {
  waiting: "text-wait",
  notified: "text-ready",
  seated: "text-ink",
  no_show: "text-alert",
  left: "text-ink/70",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const t = useTranslations("status");
  return <span className={`text-14 font-medium ${tone[status]}`}>{t(status)}</span>;
}