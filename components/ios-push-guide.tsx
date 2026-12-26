"use client";

import { useTranslations } from "next-intl";

function ShareIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink">
      <path
        d="M12 3v10m0 0l4-4m-4 4L8 9M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink">
      <path
        d="M8 4h8l1 2h3v3H4V6h3l1-2zm-2 7h12v9H6v-9z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M12 11v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-ink">
      <path
        d="M12 4a4 4 0 00-4 4v3l-1.5 2.5h11L16 11V8a4 4 0 00-4-4zm0 14a2 2 0 01-2-2h4a2 2 0 01-2 2z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IosPushGuide() {
  const t = useTranslations("guest");

  const steps = [
    { icon: <ShareIcon />, label: t("iosPushShare") },
    { icon: <HomeIcon />, label: t("iosPushAddHome") },
    { icon: <HomeIcon />, label: t("iosPushOpenHome") },
    { icon: <BellIcon />, label: t("iosPushThenAlerts") },
  ];

  return (
    <div className="rounded-control border border-line bg-paper/80 p-4">
      <p className="text-14 font-medium text-ink">{t("iosPushTitle")}</p>
      <ul className="mt-3 flex flex-col gap-2.5">
        {steps.map((step, index) => (
          <li key={index} className="flex items-center gap-3 text-14 text-ink/80">
            {step.icon}
            <span>{step.label}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-14 leading-5 text-ink/60">{t("iosTelegramHint")}</p>
    </div>
  );
}