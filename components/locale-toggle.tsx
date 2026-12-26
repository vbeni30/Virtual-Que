"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import type { AppLocale } from "@/i18n/config";
import { setLocale } from "@/lib/actions/locale";

export function LocaleToggle() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("app");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: AppLocale) {
    if (next === locale || pending) return;
    startTransition(async () => {
      await setLocale(next);
      router.refresh();
    });
  }

  return (
    <div
      className="inline-flex gap-1 rounded-control border border-line p-1 text-14"
      role="group"
      aria-label={t("language")}
    >
      <LocaleButton active={locale === "en"} disabled={pending} onClick={() => choose("en")}>
        EN
      </LocaleButton>
      <LocaleButton active={locale === "am"} disabled={pending} onClick={() => choose("am")}>
        አማ
      </LocaleButton>
    </div>
  );
}

function LocaleButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-9 min-w-10 rounded-control px-2 font-medium ${
        active ? "bg-wait text-paper" : "text-ink"
      }`}
    >
      {children}
    </button>
  );
}