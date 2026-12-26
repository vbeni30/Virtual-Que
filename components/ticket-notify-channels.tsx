"use client";

import { useTranslations } from "next-intl";

import type { NotifyKind } from "@/lib/notify/types";

function PushIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={active ? "text-ready" : "text-ink/25"}
    >
      <path
        d="M12 4a4 4 0 00-4 4v3l-1.5 2.5h11L16 11V8a4 4 0 00-4-4zm0 14a2 2 0 01-2-2h4a2 2 0 01-2 2z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TelegramIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={active ? "text-ready" : "text-ink/25"}
    >
      <path
        d="M21 5L3 11l6 2 2 6 3-7 7-7z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SmsIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={active ? "text-ready" : "text-ink/25"}
    >
      <path
        d="M6 5h12a2 2 0 012 2v9a2 2 0 01-2 2H9l-5 3V7a2 2 0 012-2z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ORDER: NotifyKind[] = ["push", "telegram", "sms"];

export function TicketNotifyChannels({ channels }: { channels: NotifyKind[] }) {
  const t = useTranslations("host");
  const active = new Set(channels);

  return (
    <ul className="flex items-center gap-1.5" aria-label={t("alertChannels")}>
      {ORDER.map((kind) => {
        const on = active.has(kind);
        const label =
          kind === "push" ? t("channelPush") : kind === "telegram" ? t("channelTelegram") : t("channelSms");
        const Icon =
          kind === "push" ? PushIcon : kind === "telegram" ? TelegramIcon : SmsIcon;

        return (
          <li key={kind}>
            <span
              className="inline-flex rounded-sm p-0.5"
              title={on ? label : `${label} (${t("channelOff")})`}
            >
              <span className="sr-only">{on ? label : `${label}, ${t("channelOff")}`}</span>
              <Icon active={on} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}